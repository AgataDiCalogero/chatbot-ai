import { INGESTION } from '../../config/constants.ts';
import { AppError } from '../../shared/errors/app-error.ts';
import { SpoonacularSearchResponseSchema } from './spoonacular.schemas.ts';
import type { SpoonacularSearchResponse } from './spoonacular.schemas.ts';

const BASE_URL = 'https://api.spoonacular.com';
const SEARCH_PATH = '/recipes/complexSearch';
const PAYMENT_REQUIRED = 402;

export interface SearchPage {
  offset: number;
  number: number;
}

export interface SpoonacularClient {
  /** Una pagina di ricette plant-based con dati completi (summary, ingredienti, istruzioni). */
  searchPlantBased(page: SearchPage): Promise<SpoonacularSearchResponse>;
}

export interface SpoonacularClientOptions {
  apiKey: string;
  /** Iniettabile nei test; di default la fetch globale di Node. */
  fetchFn?: typeof fetch;
}

/**
 * `diet=vegetarian` comprende anche le ricette vegane: il flag `vegan` arriva poi
 * dalla ricetta stessa. `instructionsRequired` scarta a monte le ricette senza procedimento.
 */
function buildSearchUrl(apiKey: string, page: SearchPage): URL {
  const url = new URL(SEARCH_PATH, BASE_URL);
  url.searchParams.set('apiKey', apiKey);
  url.searchParams.set('diet', 'vegetarian');
  url.searchParams.set('addRecipeInformation', 'true');
  url.searchParams.set('fillIngredients', 'true');
  url.searchParams.set('instructionsRequired', 'true');
  url.searchParams.set('sort', 'popularity');
  url.searchParams.set('offset', String(page.offset));
  url.searchParams.set('number', String(page.number));
  return url;
}

/** Il 402 è la quota giornaliera esaurita: l'ingestion si ferma e si rilancia il giorno dopo. */
function toAppError(status: number): AppError {
  const detail =
    status === PAYMENT_REQUIRED
      ? 'Spoonacular: quota giornaliera esaurita'
      : `Spoonacular: risposta HTTP ${status}`;
  return new AppError('INTERNAL_ERROR', { detail });
}

export function createSpoonacularClient(options: SpoonacularClientOptions): SpoonacularClient {
  const fetchFn = options.fetchFn ?? fetch;

  return {
    async searchPlantBased(page) {
      const response = await fetchFn(buildSearchUrl(options.apiKey, page), {
        signal: AbortSignal.timeout(INGESTION.SPOONACULAR_TIMEOUT_MS),
      });
      if (!response.ok) {
        throw toAppError(response.status);
      }

      const parsed = SpoonacularSearchResponseSchema.safeParse(await response.json());
      if (!parsed.success) {
        throw new AppError('INTERNAL_ERROR', {
          detail: 'Spoonacular: risposta in un formato inatteso',
          cause: parsed.error,
        });
      }
      return parsed.data;
    },
  };
}
