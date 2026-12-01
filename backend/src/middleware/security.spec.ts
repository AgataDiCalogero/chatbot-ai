import { createClient } from '@libsql/client';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.ts';
import { HTTP } from '../config/constants.ts';
import { runMigrations } from '../infrastructure/db/migrate.ts';
import { createMemoryRepository } from '../modules/memory/memory.repository.ts';
import { createMemoryService } from '../modules/memory/memory.service.ts';
import { createSilentLogger } from '../shared/testing/silent-logger.ts';
import { fakeChat } from '../shared/testing/fake-chat.ts';
import type { Client } from '../infrastructure/db/client.ts';
import type { AgentService } from '../modules/agent/agent.service.ts';

const ORIGIN = 'http://localhost:4200';
const TOKEN = 'a'.repeat(32);

const quickAgent: AgentService = {
  async runTurn(turn) {
    turn.emit({ type: 'done', messageId: 'm' });
  },
};

describe('sicurezza HTTP', () => {
  let db: Client;

  beforeEach(async () => {
    db = createClient({ url: ':memory:' });
    await runMigrations(db, createSilentLogger());
  });

  afterEach(() => {
    db.close();
  });

  it('aggiunge gli header di helmet e nasconde il server', async () => {
    const app = createApp({
      db,
      logger: createSilentLogger(),
      chat: fakeChat(),
      corsOrigins: [ORIGIN],
      ingestion: null,
      adminToken: undefined,
    });

    const response = await request(app).get('/api/health');

    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-powered-by']).toBeUndefined();
  });

  it('accetta solo le origini configurate', async () => {
    const app = createApp({
      db,
      logger: createSilentLogger(),
      chat: fakeChat(),
      corsOrigins: [ORIGIN],
      ingestion: null,
      adminToken: undefined,
    });

    const allowed = await request(app).get('/api/health').set('Origin', ORIGIN);
    const denied = await request(app).get('/api/health').set('Origin', 'https://evil.example');

    expect(allowed.headers['access-control-allow-origin']).toBe(ORIGIN);
    expect(denied.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('limita i messaggi in chat per IP con 429 nel formato condiviso', async () => {
    const memory = createMemoryService(createMemoryRepository(db));
    const id = await memory.createConversation();
    const app = createApp({
      db,
      logger: createSilentLogger(),
      chat: { memory, agent: quickAgent },
      corsOrigins: [],
      ingestion: null,
      adminToken: undefined,
    });

    for (let i = 0; i < HTTP.CHAT_RATE_LIMIT_PER_MINUTE; i += 1) {
      await request(app).post(`/api/conversations/${id}/messages`).send({ message: 'ciao' });
    }
    const blocked = await request(app)
      .post(`/api/conversations/${id}/messages`)
      .send({ message: 'ciao' });
    const stillOk = await request(app).get(`/api/conversations/${id}/messages`);

    expect(blocked.status).toBe(429);
    expect(blocked.body).toEqual({ error: { code: 'RATE_LIMITED', message: expect.any(String) } });
    expect(stillOk.status).toBe(200);
  });

  it('limita le chiamate admin per ora', async () => {
    const app = createApp({
      db,
      logger: createSilentLogger(),
      chat: fakeChat(),
      corsOrigins: [],
      ingestion: { run: async () => ({ fetched: 0, skipped: 0, ingested: 0 }) },
      adminToken: TOKEN,
    });

    for (let i = 0; i < HTTP.ADMIN_RATE_LIMIT_PER_HOUR; i += 1) {
      await request(app).post('/api/admin/ingest').set('Authorization', `Bearer ${TOKEN}`);
    }
    const blocked = await request(app)
      .post('/api/admin/ingest')
      .set('Authorization', `Bearer ${TOKEN}`);

    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('RATE_LIMITED');
  });
});
