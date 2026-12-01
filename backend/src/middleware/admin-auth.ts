import { createHash, timingSafeEqual } from 'node:crypto';
import { AppError } from '../shared/errors/app-error.ts';
import type { RequestHandler } from 'express';

const BEARER_PREFIX = 'Bearer ';

/** Confronto degli hash: tempo costante e nessuna informazione sulla lunghezza del token. */
function tokensMatch(provided: string, expected: string): boolean {
  const a = createHash('sha256').update(provided).digest();
  const b = createHash('sha256').update(expected).digest();
  return timingSafeEqual(a, b);
}

/** Protegge le rotte admin con `Authorization: Bearer <ADMIN_TOKEN>`. */
export function createAdminAuth(adminToken: string): RequestHandler {
  return (req, _res, next) => {
    const header = req.header('authorization') ?? '';
    const provided = header.startsWith(BEARER_PREFIX) ? header.slice(BEARER_PREFIX.length) : '';
    if (!provided || !tokensMatch(provided, adminToken)) {
      next(new AppError('UNAUTHORIZED'));
      return;
    }
    next();
  };
}
