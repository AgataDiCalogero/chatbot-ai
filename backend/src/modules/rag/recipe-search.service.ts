import { RAG } from '../../config/constants.ts';
import type { RecipeCardDto } from '@planty-chef/contracts';
import type { EmbeddingService } from '../../infrastructure/openai/embedding-service.ts';
import type { Logger } from '../../shared/logger.ts';
import type { RecipeSearchRepository, ScoredRecipe } from './recipe-search.repository.ts';
import type { SearchCriteria } from './search-criteria.schema.ts';

export interface RecipeSearchService {
  /** Al massimo TOP_K schede pertinenti con la distanza; lista vuota se nessuna supera la soglia. */
  search(criteria: SearchCriteria): Promise<ScoredRecipe[]>;
  /** Scheda con ingredienti e procedimento, oppure null se l'id non esiste. */
  getDetails(recipeId: number): Promise<RecipeCardDto | null>;
}

export interface RecipeSearchDependencies {
  repository: RecipeSearchRepository;
  embeddings: EmbeddingService;
  logger: Logger;
}

/**
 * La query dell'LLM viene vettorizzata con lo stesso modello dell'ingestion; i filtri rigidi
 * li applica il database, la soglia di pertinenza la applica qui.
 */
export function createRecipeSearchService(deps: RecipeSearchDependencies): RecipeSearchService {
  return {
    async search(criteria) {
      const [embedding] = await deps.embeddings.embed([criteria.query]);
      if (!embedding) {
        return [];
      }
      const scored = await deps.repository.search(criteria, embedding, RAG.TOP_K);
      const relevant = scored.filter((item) => item.distance <= RAG.SIMILARITY_MAX_DISTANCE);

      deps.logger.debug(
        { query: criteria.query, distances: scored.map((item) => item.distance) },
        'ricerca ricette',
      );
      return relevant;
    },

    async getDetails(recipeId) {
      return deps.repository.findDetails(recipeId);
    },
  };
}
