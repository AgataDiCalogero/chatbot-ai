import { Router } from 'express';
import { createAdminAuth } from '../../middleware/admin-auth.ts';
import { createIngestHandler } from './ingestion.controller.ts';
import type { IngestionService } from './ingestion.service.ts';

/**
 * POST /api/admin/ingest. La chiamata è sincrona: con qualche centinaio di ricette
 * dura minuti, accettabile per un'operazione una tantum lanciata a mano.
 */
export function createIngestionRouter(service: IngestionService, adminToken: string): Router {
  const router = Router();
  router.post('/ingest', createAdminAuth(adminToken), createIngestHandler(service));
  return router;
}
