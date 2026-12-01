/** Codici di errore applicativi: il backend li emette, il frontend li traduce in messaggi per l'utente. */
export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED'
  | 'NOT_FOUND'
  | 'CONVERSATION_NOT_FOUND'
  | 'RATE_LIMITED'
  | 'LLM_UNAVAILABLE'
  | 'LLM_TIMEOUT'
  | 'INTERNAL_ERROR';

/** Corpo di ogni risposta HTTP di errore (mai stack trace o dettagli interni). */
export interface ApiErrorBody {
  error: {
    code: ErrorCode;
    message: string;
  };
}
