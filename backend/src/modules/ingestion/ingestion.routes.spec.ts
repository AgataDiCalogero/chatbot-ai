import { createClient } from '@libsql/client';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.ts';
import { INGESTION } from '../../config/constants.ts';
import { createSilentLogger } from '../../shared/testing/silent-logger.ts';
import { fakeChat } from '../../shared/testing/fake-chat.ts';
import type { Client } from '../../infrastructure/db/client.ts';
import type { IngestionOptions, IngestionService } from './ingestion.service.ts';

const TOKEN = 'a'.repeat(32);

function fakeService(): IngestionService & { calls: IngestionOptions[] } {
  const calls: IngestionOptions[] = [];
  return {
    calls,
    async run(options) {
      calls.push(options);
      return { fetched: 1, skipped: 0, ingested: 1 };
    },
  };
}

describe('POST /api/admin/ingest', () => {
  let db: Client;

  beforeEach(() => {
    db = createClient({ url: ':memory:' });
  });

  afterEach(() => {
    db.close();
  });

  function makeApp(service: IngestionService | null, adminToken: string | undefined) {
    return createApp({
      db,
      logger: createSilentLogger(),
      chat: fakeChat(),
      corsOrigins: [],
      ingestion: service,
      adminToken,
    });
  }

  it('rifiuta la richiesta senza token', async () => {
    const response = await request(makeApp(fakeService(), TOKEN)).post('/api/admin/ingest');

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
  });

  it('rifiuta un token sbagliato', async () => {
    const response = await request(makeApp(fakeService(), TOKEN))
      .post('/api/admin/ingest')
      .set('Authorization', `Bearer ${'b'.repeat(32)}`);

    expect(response.status).toBe(401);
  });

  it('avvia l’ingestion con il limite richiesto', async () => {
    const service = fakeService();

    const response = await request(makeApp(service, TOKEN))
      .post('/api/admin/ingest')
      .set('Authorization', `Bearer ${TOKEN}`)
      .send({ limit: 5 });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ fetched: 1, skipped: 0, ingested: 1 });
    expect(service.calls).toEqual([{ limit: 5 }]);
  });

  it('usa il limite di default senza corpo', async () => {
    const service = fakeService();

    await request(makeApp(service, TOKEN))
      .post('/api/admin/ingest')
      .set('Authorization', `Bearer ${TOKEN}`);

    expect(service.calls).toEqual([{ limit: INGESTION.DEFAULT_LIMIT }]);
  });

  it('risponde 400 con un limite non valido', async () => {
    const response = await request(makeApp(fakeService(), TOKEN))
      .post('/api/admin/ingest')
      .set('Authorization', `Bearer ${TOKEN}`)
      .send({ limit: 0 });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('non espone la rotta senza ADMIN_TOKEN o senza chiave Spoonacular', async () => {
    const noToken = await request(makeApp(fakeService(), undefined)).post('/api/admin/ingest');
    const noService = await request(makeApp(null, TOKEN)).post('/api/admin/ingest');

    expect(noToken.status).toBe(404);
    expect(noService.status).toBe(404);
  });
});
