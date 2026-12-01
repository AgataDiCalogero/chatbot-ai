import { AppError, toApiErrorBody } from '../shared/errors/app-error.ts';
import type { ErrorRequestHandler, RequestHandler } from 'express';
import type { Logger } from '../shared/logger.ts';

const SERVER_ERROR_THRESHOLD = 500;

/** Qualsiasi rotta non riconosciuta finisce nel gestore centrale degli errori. */
export const notFoundHandler: RequestHandler = (_req, _res, next) => {
  next(new AppError('NOT_FOUND'));
};

/**
 * Unico punto in cui un errore diventa una risposta HTTP. Gli errori imprevisti
 * vengono loggati per intero ma verso il client esce solo codice e messaggio neutro.
 */
export function createErrorHandler(logger: Logger): ErrorRequestHandler {
  return (error, req, res, _next) => {
    const appError =
      error instanceof AppError ? error : new AppError('INTERNAL_ERROR', { cause: error });

    if (appError.status >= SERVER_ERROR_THRESHOLD) {
      logger.error({ err: error, path: req.path }, 'richiesta fallita');
    } else {
      logger.warn({ code: appError.code, path: req.path }, 'richiesta rifiutata');
    }

    res.status(appError.status).json(toApiErrorBody(appError));
  };
}
