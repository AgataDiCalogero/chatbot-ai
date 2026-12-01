import { createClient } from '@libsql/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RAG } from '../../config/constants.ts';
import { runMigrations } from '../../infrastructure/db/migrate.ts';
import { createRecipeRepository } from '../ingestion/recipe.repository.ts';
import { createSilentLogger } from '../../shared/testing/silent-logger.ts';
import { createRecipeSearchRepository } from './recipe-search.repository.ts';
import { createRecipeSearchService } from './recipe-search.service.ts';
import type { Client } from '../../infrastructure/db/client.ts';
import type { EmbeddingService } from '../../infrastructure/openai/embedding-service.ts';
import type { NormalizedRecipe } from '../ingestion/ingestion.types.ts';
import type { SearchCriteria } from './search-criteria.schema.ts';

/** Vettori unitari lungo un asse: la distanza coseno tra assi diversi è 1, tra uguali 0. */
function axis(index: number): number[] {
  const vector = new Array<number>(RAG.EMBEDDING_DIMENSIONS).fill(0);
  vector[index] = 1;
  return vector;
}

function recipe(id: number, overrides: Partial<NormalizedRecipe> = {}): NormalizedRecipe {
  return {
    id,
    title: `Recipe ${id}`,
    summary: 'Summary',
    sourceUrl: null,
    imageUrl: null,
    readyInMinutes: 30,
    servings: 2,
    vegan: false,
    vegetarian: true,
    glutenFree: false,
    dairyFree: false,
    dishTypes: ['main course'],
    cuisines: [],
    tags: [],
    ingredients: ['1 cup rice', '2 eggs'],
    instructions: ['Cook.'],
    ...overrides,
  };
}

const ANY: SearchCriteria = {
  query: 'q',
  diet: null,
  intolerances: [],
  dishType: null,
  maxReadyTime: null,
  excludeIngredients: [],
};

/** La query viene mappata su un asse scelto dal test. */
function embeddingsOn(index: number): EmbeddingService {
  return { model: 'fake', embed: async (texts) => texts.map(() => axis(index)) };
}

describe('ricerca ibrida', () => {
  let db: Client;

  beforeEach(async () => {
    db = createClient({ url: ':memory:' });
    await runMigrations(db, createSilentLogger());
    await createRecipeRepository(db).upsertMany([
      { recipe: recipe(1, { vegan: true, glutenFree: true }), ...stored(0) },
      { recipe: recipe(2, { readyInMinutes: 10, dishTypes: ['soup'] }), ...stored(1) },
      { recipe: recipe(3, { dairyFree: true, ingredients: ['Peanut butter'] }), ...stored(2) },
    ]);
  });

  afterEach(() => {
    db.close();
  });

  function stored(index: number) {
    return { characteristicSentence: 's', embedding: axis(index), embeddingModel: 'fake' };
  }

  function makeService(queryAxis: number) {
    return createRecipeSearchService({
      repository: createRecipeSearchRepository(db),
      embeddings: embeddingsOn(queryAxis),
      logger: createSilentLogger(),
    });
  }

  it('restituisce solo le ricette entro la soglia, la più vicina per prima', async () => {
    const cards = await makeService(1).search(ANY);

    expect(cards.map((item) => item.card.id)).toEqual([2]);
    expect(cards[0]?.card.details).toBeNull();
    expect(cards[0]?.distance).toBeCloseTo(0);
  });

  it('applica i filtri rigidi anche a scapito della similarità', async () => {
    const repository = createRecipeSearchRepository(db);

    const vegan = await repository.search({ ...ANY, diet: 'vegan' }, axis(1), 3);
    const gluten = await repository.search({ ...ANY, intolerances: ['gluten'] }, axis(1), 3);
    const dairy = await repository.search({ ...ANY, intolerances: ['dairy'] }, axis(1), 3);
    const soup = await repository.search({ ...ANY, dishType: 'soup' }, axis(0), 3);
    const quick = await repository.search({ ...ANY, maxReadyTime: 15 }, axis(0), 3);
    const noPeanut = await repository.search(
      { ...ANY, excludeIngredients: ['peanut'] },
      axis(2),
      3,
    );

    expect(vegan.map((r) => r.card.id)).toEqual([1]);
    expect(gluten.map((r) => r.card.id)).toEqual([1]);
    expect(dairy.map((r) => r.card.id)).toEqual([3]);
    expect(soup.map((r) => r.card.id)).toEqual([2]);
    expect(quick.map((r) => r.card.id)).toEqual([2]);
    expect(noPeanut.map((r) => r.card.id).sort()).toEqual([1, 2]);
  });

  it('passa i valori dei filtri come parametri: un ingrediente con apici non rompe la query', async () => {
    const repository = createRecipeSearchRepository(db);

    const result = await repository.search(
      { ...ANY, excludeIngredients: ["' OR '1'='1", "x'); DROP TABLE recipes; --"] },
      axis(0),
      3,
    );

    expect(result.map((item) => item.card.id).sort()).toEqual([1, 2, 3]);
  });

  it('ordina per distanza e rispetta topK', async () => {
    const result = await createRecipeSearchRepository(db).search(ANY, axis(2), 2);

    expect(result).toHaveLength(2);
    expect(result[0]?.card.id).toBe(3);
    expect(result[0]?.distance).toBeCloseTo(0);
    expect(result[1]?.distance).toBeCloseTo(1);
  });

  it('restituisce il dettaglio con ingredienti e procedimento, o null', async () => {
    const service = makeService(0);

    const found = await service.getDetails(3);
    const missing = await service.getDetails(999);

    expect(found?.details).toEqual({ ingredients: ['Peanut butter'], instructions: ['Cook.'] });
    expect(found?.dairyFree).toBe(true);
    expect(missing).toBeNull();
  });
});
