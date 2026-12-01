import { APIConnectionTimeoutError } from 'openai';
import { AppError } from '../../shared/errors/app-error.ts';

/**
 * Traduce qualsiasi errore dell'SDK OpenAI nei due codici applicativi previsti.
 * Un AppError già formato passa inalterato.
 */
export function toLlmAppError(error: unknown): AppError {
  if (error instanceof AppError) {
    return error;
  }
  if (error instanceof APIConnectionTimeoutError) {
    return new AppError('LLM_TIMEOUT', { cause: error });
  }
  return new AppError('LLM_UNAVAILABLE', { cause: error });
}
