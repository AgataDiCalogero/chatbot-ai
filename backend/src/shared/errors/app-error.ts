import type { ApiErrorBody, ErrorCode } from '@planty-chef/contracts';

const STATUS_BY_CODE: Record<ErrorCode, number> = {
  VALIDATION_ERROR: 400,
  UNAUTHORIZED: 401,
  NOT_FOUND: 404,
  CONVERSATION_NOT_FOUND: 404,
  RATE_LIMITED: 429,
  INTERNAL_ERROR: 500,
  LLM_UNAVAILABLE: 502,
  LLM_TIMEOUT: 504,
};

/** Messaggi neutri: i testi mostrati all'utente vengono dal frontend, a partire dal codice. */
const PUBLIC_MESSAGE_BY_CODE: Record<ErrorCode, string> = {
  VALIDATION_ERROR: 'Richiesta non valida.',
  UNAUTHORIZED: 'Autorizzazione mancante o non valida.',
  NOT_FOUND: 'Risorsa non trovata.',
  CONVERSATION_NOT_FOUND: 'Conversazione non trovata.',
  RATE_LIMITED: 'Troppe richieste, riprova tra poco.',
  INTERNAL_ERROR: 'Errore interno del server.',
  LLM_UNAVAILABLE: 'Il servizio di intelligenza artificiale non è raggiungibile.',
  LLM_TIMEOUT: 'Il servizio di intelligenza artificiale non ha risposto in tempo.',
};

/** Unico errore che i layer applicativi lanciano: porta con sé codice, stato HTTP e messaggio pubblico. */
export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly publicMessage: string;

  constructor(code: ErrorCode, options?: { detail?: string; cause?: unknown }) {
    super(options?.detail ?? PUBLIC_MESSAGE_BY_CODE[code], { cause: options?.cause });
    this.name = 'AppError';
    this.code = code;
    this.status = STATUS_BY_CODE[code];
    this.publicMessage = PUBLIC_MESSAGE_BY_CODE[code];
  }
}

/** Corpo della risposta di errore: mai stack trace né dettagli interni. */
export function toApiErrorBody(error: AppError): ApiErrorBody {
  return { error: { code: error.code, message: error.publicMessage } };
}
