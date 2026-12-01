import { Router } from 'express';
import type { HealthResponse } from '@planty-chef/contracts';
import type { Client } from '../../infrastructure/db/client.ts';

const SERVICE_UNAVAILABLE = 503;

async function isDatabaseReachable(db: Client): Promise<boolean> {
  try {
    await db.execute('SELECT 1');
    return true;
  } catch {
    return false;
  }
}

/**
 * Stato del servizio. Il frontend lo chiama all'avvio anche per "svegliare" il backend,
 * che sul piano gratuito di Render va in sospensione dopo un quarto d'ora di inattività.
 */
export function createHealthRouter(db: Client): Router {
  const router = Router();

  router.get('/', async (_req, res) => {
    const reachable = await isDatabaseReachable(db);
    const body: HealthResponse = {
      status: reachable ? 'ok' : 'degraded',
      db: reachable ? 'up' : 'down',
    };

    res.status(reachable ? 200 : SERVICE_UNAVAILABLE).json(body);
  });

  return router;
}
