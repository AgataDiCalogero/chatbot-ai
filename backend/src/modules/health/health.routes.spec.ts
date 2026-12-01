import { createClient } from '@libsql/client';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.ts';
import { createSilentLogger } from '../../shared/testing/silent-logger.ts';
import { fakeChat } from '../../shared/testing/fake-chat.ts';
import type { Client } from '../../infrastructure/db/client.ts';

describe('GET /api/health', () => {
  let db: Client;

  beforeEach(() => {
    db = createClient({ url: ':memory:' });
  });

  afterEach(() => {
    db.close();
  });

  it('risponde ok quando il database è raggiungibile', async () => {
    const app = createApp({
      db,
      logger: createSilentLogger(),
      chat: fakeChat(),
      corsOrigins: [],
      ingestion: null,
      adminToken: undefined,
    });

    const response = await request(app).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok', db: 'up' });
  });

  it('segnala il degrado quando il database non risponde', async () => {
    const app = createApp({
      db,
      logger: createSilentLogger(),
      chat: fakeChat(),
      corsOrigins: [],
      ingestion: null,
      adminToken: undefined,
    });
    db.close();

    const response = await request(app).get('/api/health');

    expect(response.status).toBe(503);
    expect(response.body).toEqual({ status: 'degraded', db: 'down' });
  });

  it('risponde 404 con il formato di errore condiviso su una rotta inesistente', async () => {
    const app = createApp({
      db,
      logger: createSilentLogger(),
      chat: fakeChat(),
      corsOrigins: [],
      ingestion: null,
      adminToken: undefined,
    });

    const response = await request(app).get('/api/inesistente');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: { code: 'NOT_FOUND', message: expect.any(String) } });
  });
});
