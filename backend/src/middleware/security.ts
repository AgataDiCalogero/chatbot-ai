import cors from 'cors';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { HTTP } from '../config/constants.ts';
import { AppError } from '../shared/errors/app-error.ts';
import type { RequestHandler } from 'express';

const ONE_MINUTE_MS = 60_000;
const ONE_HOUR_MS = 3_600_000;

/** Header di sicurezza standard. L'API serve solo JSON ed SSE: nessuna CSP da personalizzare. */
export const securityHeaders: RequestHandler = helmet();

/** Solo le origini del frontend dichiarate in `CORS_ORIGINS`; niente credenziali. */
export function corsFor(origins: readonly string[]): RequestHandler {
  return cors({ origin: [...origins], methods: ['GET', 'POST'] });
}

/**
 * I limiti passano dall'error handler, così la risposta 429 ha lo stesso formato
 * di tutti gli altri errori. Conteggio per IP (dietro proxy: `trust proxy` in app.ts).
 */
function limiter(limit: number, windowMs: number): RequestHandler {
  return rateLimit({
    limit,
    windowMs,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) => next(new AppError('RATE_LIMITED')),
  });
}

/** Messaggi in chat: ogni turno costa token LLM. */
export const chatRateLimit: RequestHandler = limiter(
  HTTP.CHAT_RATE_LIMIT_PER_MINUTE,
  ONE_MINUTE_MS,
);

/** Ingestion: consuma quota Spoonacular e OpenAI. */
export const adminRateLimit: RequestHandler = limiter(HTTP.ADMIN_RATE_LIMIT_PER_HOUR, ONE_HOUR_MS);
