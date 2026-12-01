import { createClient } from '@libsql/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { INGESTION, RAG } from '../../config/constants.ts';
import { runMigrations } from '../../infrastructure/db/migrate.ts';
import { AppError } from '../../shared/errors/app-error.ts';
import { createSilentLogger } from '../../shared/testing/silent-logger.ts';
import { createIngestionService } from './ingestion.service.ts';
import { createRecipeRepository } from './recipe.repository.ts';
import type { Client } from '../../infrastructure/db/client.ts';
import type { EmbeddingService } from '../../infrastructure/openai/embedding-service.ts';
import type {
  SpoonacularClient,
  SearchPage,
} from '../../infrastructure/spoonacular/spoonacular-client.ts';
import type { SpoonacularRecipe } from '../../infrastructure/spoonacular/spoonacular.schemas.ts';
import type { SentenceGenerator } from './sentence-generator.ts';

function rawRecipe(id: number, overrides: Partial<SpoonacularRecipe> = {}): SpoonacularRecipe {
  return {
    id,
    title: `Recipe ${id}`,
    summary: `<p>Summary ${id}</p>`,
    vegan: true,
    vegetarian: true,
    glutenFree: false,
    dairyFree: true,
    dishTypes: ['main course'],
    cuisines: [],
    diets: ['vegan'],
    extendedIngredients: [{ original: '1 cup rice' }],
    analyzedInstructions: [{ steps: [{ number: 1, step: 'Cook.' }] }],
    ...overrides,
  };
}

/** Pagine servite in ordine: l'ultima chiamata oltre la lista restituisce una pagina vuota. */
function fakeSpoonacular(
  pages: SpoonacularRecipe[][],
  total = pages.flat().length,
): SpoonacularClient & { calls: SearchPage[] } {
  const calls: SearchPage[] = [];
  return {
    calls,
    async searchPlantBased(page) {
      calls.push(page);
      const results = pages[calls.length - 1] ?? [];
      return { results, offset: page.offset, number: page.number, totalResults: total };
    },
  };
}

const sentences: SentenceGenerator = {
  async generate(recipes) {
    return new Map(recipes.map((recipe) => [recipe.id, `Sentence ${recipe.id}`]));
  },
};

const embeddings: EmbeddingService = {
  model: 'fake-embedding',
  async embed(texts) {
    return texts.map(() => Array.from({ length: RAG.EMBEDDING_DIMENSIONS }, () => 0.5));
  },
};

describe('IngestionService', () => {
  let db: Client;

  beforeEach(async () => {
    db = createClient({ url: ':memory:' });
    await runMigrations(db, createSilentLogger());
  });

  afterEach(() => {
    db.close();
  });

  function makeService(spoonacular: SpoonacularClient, generator = sentences) {
    return createIngestionService({
      spoonacular,
      sentences: generator,
      embeddings,
      repository: createRecipeRepository(db),
      logger: createSilentLogger(),
    });
  }

  it('salva le ricette con frase, embedding e campi normalizzati', async () => {
    const service = makeService(fakeSpoonacular([[rawRecipe(1), rawRecipe(2)]]));

    const result = await service.run({ limit: 2 });

    expect(result).toEqual({ fetched: 2, skipped: 0, ingested: 2 });
    const rows = await db.execute(
      'SELECT id, summary, characteristic_sentence, embedding_model, vector_extract(embedding) AS v FROM recipes ORDER BY id',
    );
    expect(rows.rows).toHaveLength(2);
    expect(rows.rows[0]?.summary).toBe('Summary 1');
    expect(rows.rows[0]?.characteristic_sentence).toBe('Sentence 1');
    expect(rows.rows[0]?.embedding_model).toBe('fake-embedding');
    expect(JSON.parse(String(rows.rows[0]?.v))).toHaveLength(RAG.EMBEDDING_DIMENSIONS);
  });

  it('al rilancio salta gli id già presenti senza creare duplicati', async () => {
    await makeService(fakeSpoonacular([[rawRecipe(1)]])).run({ limit: 1 });

    const result = await makeService(fakeSpoonacular([[rawRecipe(1), rawRecipe(2)]])).run({
      limit: 2,
    });

    expect(result).toEqual({ fetched: 2, skipped: 1, ingested: 1 });
    const count = await db.execute('SELECT COUNT(*) AS n FROM recipes');
    expect(Number(count.rows[0]?.n)).toBe(2);
  });

  it('scarta le ricette senza ingredienti o procedimento', async () => {
    const service = makeService(
      fakeSpoonacular([[rawRecipe(1, { extendedIngredients: [] }), rawRecipe(2)]]),
    );

    const result = await service.run({ limit: 2 });

    expect(result).toEqual({ fetched: 2, skipped: 1, ingested: 1 });
  });

  it('conserva le pagine già salvate quando la quota finisce alla pagina dopo', async () => {
    const firstPage = Array.from({ length: INGESTION.PAGE_SIZE }, (_, i) => rawRecipe(i + 1));
    const spoonacular = fakeSpoonacular([firstPage], INGESTION.PAGE_SIZE * 2);
    const quotaExhausted: SpoonacularClient = {
      async searchPlantBased(page) {
        if (page.offset > 0) {
          throw new AppError('INTERNAL_ERROR', { detail: 'quota' });
        }
        return spoonacular.searchPlantBased(page);
      },
    };

    await expect(
      makeService(quotaExhausted).run({ limit: INGESTION.PAGE_SIZE + 1 }),
    ).rejects.toBeInstanceOf(AppError);

    const ids = await createRecipeRepository(db).listIds();
    expect(ids.size).toBe(INGESTION.PAGE_SIZE);
  });

  it('rispetta il limite e la dimensione di pagina', async () => {
    const spoonacular = fakeSpoonacular([[rawRecipe(1)]]);

    await makeService(spoonacular).run({ limit: 1 });

    expect(spoonacular.calls).toEqual([{ offset: 0, number: 1 }]);
  });
});
