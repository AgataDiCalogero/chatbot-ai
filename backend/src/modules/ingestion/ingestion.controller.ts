import { AppError } from '../../shared/errors/app-error.ts';
import { IngestRequestSchema } from './ingestion.schemas.ts';
import type { RequestHandler } from 'express';
import type { IngestionService } from './ingestion.service.ts';

/** Valida il corpo, delega al servizio e risponde con il riepilogo: nessuna logica qui. */
export function createIngestHandler(service: IngestionService): RequestHandler {
  return async (req, res, next) => {
    const parsed = IngestRequestSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      next(new AppError('VALIDATION_ERROR', { cause: parsed.error }));
      return;
    }

    try {
      const result = await service.run({ limit: parsed.data.limit });
      res.json(result);
    } catch (error) {
      next(error);
    }
  };
}
