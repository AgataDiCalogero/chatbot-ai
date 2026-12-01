import { z } from 'zod';
import { INGESTION } from '../../config/constants.ts';

/** Corpo di POST /api/admin/ingest: solo il limite, opzionale. */
export const IngestRequestSchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(INGESTION.MAX_LIMIT).default(INGESTION.DEFAULT_LIMIT),
  })
  .strict();

export type IngestRequest = z.infer<typeof IngestRequestSchema>;
