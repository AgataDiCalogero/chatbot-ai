import { INGESTION } from '../../config/constants.ts';
import { mapSpoonacularRecipe } from './recipe.mapper.ts';
import type { IngestionResult } from '@planty-chef/contracts';
import type { EmbeddingService } from '../../infrastructure/openai/embedding-service.ts';
import type { SpoonacularClient } from '../../infrastructure/spoonacular/spoonacular-client.ts';
import type { Logger } from '../../shared/logger.ts';
import type { NormalizedRecipe } from './ingestion.types.ts';
import type { RecipeRepository, RecipeToStore } from './recipe.repository.ts';
import type { SentenceGenerator } from './sentence-generator.ts';

export interface IngestionDependencies {
  spoonacular: SpoonacularClient;
  sentences: SentenceGenerator;
  embeddings: EmbeddingService;
  repository: RecipeRepository;
  logger: Logger;
}

export interface IngestionOptions {
  /** Numero massimo di ricette da chiedere a Spoonacular. */
  limit: number;
}

export interface IngestionService {
  run(options: IngestionOptions): Promise<IngestionResult>;
}

function chunk<T>(items: readonly T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
}

/** Senza ingredienti o procedimento la ricetta non serve né alla chat né alle card. */
function isUsable(recipe: NormalizedRecipe): boolean {
  return recipe.ingredients.length > 0 && recipe.instructions.length > 0;
}

async function enrich(
  deps: IngestionDependencies,
  recipes: readonly NormalizedRecipe[],
): Promise<RecipeToStore[]> {
  const sentences = new Map<number, string>();
  for (const group of chunk(recipes, INGESTION.SENTENCE_BATCH_SIZE)) {
    for (const [id, sentence] of await deps.sentences.generate(group)) {
      sentences.set(id, sentence);
    }
  }

  const stored: RecipeToStore[] = [];
  for (const group of chunk(recipes, INGESTION.EMBEDDING_BATCH_SIZE)) {
    const texts = group.map((recipe) => sentences.get(recipe.id) ?? '');
    const vectors = await deps.embeddings.embed(texts);
    group.forEach((recipe, index) => {
      stored.push({
        recipe,
        characteristicSentence: texts[index] ?? '',
        embedding: vectors[index] ?? [],
        embeddingModel: deps.embeddings.model,
      });
    });
  }
  return stored;
}

/**
 * Una pagina alla volta: fetch, normalizzazione, frasi, embedding, scrittura.
 * Ogni pagina viene salvata prima di chiedere la successiva, così un errore di quota
 * (Spoonacular o OpenAI) lascia il lavoro fatto nel database e il rilancio riparte dagli id mancanti.
 */
export function createIngestionService(deps: IngestionDependencies): IngestionService {
  return {
    async run({ limit }) {
      const known = await deps.repository.listIds();
      const result: IngestionResult = { fetched: 0, skipped: 0, ingested: 0 };

      let offset = 0;
      let total = Number.POSITIVE_INFINITY;
      while (offset < Math.min(limit, total)) {
        const number = Math.min(INGESTION.PAGE_SIZE, limit - offset);
        const page = await deps.spoonacular.searchPlantBased({ offset, number });
        total = page.totalResults;
        offset += number;
        result.fetched += page.results.length;

        const fresh = page.results.map(mapSpoonacularRecipe).filter(isUsable);
        const toIngest = fresh.filter((recipe) => !known.has(recipe.id));
        result.skipped += page.results.length - toIngest.length;

        const stored = await enrich(deps, toIngest);
        await deps.repository.upsertMany(stored);
        result.ingested += stored.length;
        deps.logger.info({ ...result }, 'pagina di ingestion salvata');

        if (page.results.length < number) {
          break;
        }
      }
      return result;
    },
  };
}
