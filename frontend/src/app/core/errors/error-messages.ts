import { HttpErrorResponse } from '@angular/common/http';
import { UI_TEXT } from '../i18n/ui-text';
import type { ApiErrorBody, ErrorCode } from '@planty-chef/contracts';

/** Codici gestiti dal frontend: quelli del backend più il caso "server non raggiungibile". */
export type UiErrorCode = ErrorCode | 'NETWORK';

const KNOWN_CODES = new Set<string>(Object.keys(UI_TEXT.errors));

function isApiErrorBody(value: unknown): value is ApiErrorBody {
  if (typeof value !== 'object' || value === null || !('error' in value)) {
    return false;
  }
  const { error } = value as { error?: { code?: unknown } };
  return typeof error?.code === 'string' && KNOWN_CODES.has(error.code);
}

/** Traduce qualsiasi errore HTTP nel codice applicativo; i testi per l'utente stanno in UI_TEXT. */
export function toUiErrorCode(error: unknown): UiErrorCode {
  if (error instanceof HttpErrorResponse) {
    if (isApiErrorBody(error.error)) {
      return error.error.error.code;
    }
    return error.status === 0 ? 'NETWORK' : 'INTERNAL_ERROR';
  }
  return 'INTERNAL_ERROR';
}

export function errorMessage(code: UiErrorCode): string {
  return UI_TEXT.errors[code];
}
