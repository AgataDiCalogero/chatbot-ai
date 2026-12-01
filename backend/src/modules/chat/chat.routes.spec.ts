import { createClient } from '@libsql/client';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.ts';
import { runMigrations } from '../../infrastructure/db/migrate.ts';
import { AppError } from '../../shared/errors/app-error.ts';
import { createSilentLogger } from '../../shared/testing/silent-logger.ts';
import { createMemoryRepository } from '../memory/memory.repository.ts';
import { createMemoryService } from '../memory/memory.service.ts';
import type { ChatStreamEvent } from '@planty-chef/contracts';
import type { Client } from '../../infrastructure/db/client.ts';
import type { AgentService } from '../agent/agent.service.ts';
import type { MemoryService } from '../memory/memory.service.ts';

/** Agent finto: emette una sequenza fissa, oppure fallisce a stream aperto. */
function fakeAgent(fail = false): AgentService {
  return {
    async runTurn(turn) {
      turn.emit({ type: 'text_delta', delta: 'Ciao' });
      if (fail) {
        throw new AppError('LLM_UNAVAILABLE');
      }
      await turn.signal;
      turn.emit({ type: 'done', messageId: 'm1' });
    },
  };
}

function parseFrames(text: string): ChatStreamEvent[] {
  return text
    .split('\n\n')
    .filter((frame) => frame.startsWith('data: '))
    .map((frame) => JSON.parse(frame.slice('data: '.length)) as ChatStreamEvent);
}

describe('rotte chat', () => {
  let db: Client;
  let memory: MemoryService;

  beforeEach(async () => {
    db = createClient({ url: ':memory:' });
    await runMigrations(db, createSilentLogger());
    memory = createMemoryService(createMemoryRepository(db));
  });

  afterEach(() => {
    db.close();
  });

  function makeApp(agent = fakeAgent()) {
    return createApp({
      db,
      logger: createSilentLogger(),
      chat: { memory, agent },
      corsOrigins: [],
      ingestion: null,
      adminToken: undefined,
    });
  }

  it('crea una conversazione e restituisce lo storico vuoto', async () => {
    const created = await request(makeApp()).post('/api/conversations');
    const history = await request(makeApp()).get(`/api/conversations/${created.body.id}/messages`);

    expect(created.status).toBe(201);
    expect(history.status).toBe(200);
    expect(history.body).toEqual({ id: created.body.id, messages: [] });
  });

  it('risponde CONVERSATION_NOT_FOUND su id sconosciuto o malformato', async () => {
    const unknown = await request(makeApp()).get(
      '/api/conversations/00000000-0000-4000-8000-000000000000/messages',
    );
    const malformed = await request(makeApp()).post('/api/conversations/abc/messages').send({
      message: 'ciao',
    });

    expect(unknown.status).toBe(404);
    expect(unknown.body.error.code).toBe('CONVERSATION_NOT_FOUND');
    expect(malformed.status).toBe(404);
  });

  it('rifiuta un messaggio vuoto o troppo lungo con 400', async () => {
    const id = await memory.createConversation();

    const empty = await request(makeApp()).post(`/api/conversations/${id}/messages`).send({
      message: '  ',
    });
    const long = await request(makeApp())
      .post(`/api/conversations/${id}/messages`)
      .send({
        message: 'x'.repeat(1001),
      });

    expect(empty.status).toBe(400);
    expect(long.status).toBe(400);
    expect(empty.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('risponde in SSE con gli eventi dell’agent', async () => {
    const id = await memory.createConversation();

    const response = await request(makeApp())
      .post(`/api/conversations/${id}/messages`)
      .send({ message: 'ciao' })
      .buffer(true)
      .parse((res, done) => {
        let text = '';
        res.on('data', (chunk: Buffer) => (text += chunk.toString()));
        res.on('end', () => done(null, text));
      });

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('text/event-stream');
    expect(parseFrames(response.body as string)).toEqual([
      { type: 'text_delta', delta: 'Ciao' },
      { type: 'done', messageId: 'm1' },
    ]);
  });

  it('a stream aperto un errore diventa un evento error', async () => {
    const id = await memory.createConversation();

    const response = await request(makeApp(fakeAgent(true)))
      .post(`/api/conversations/${id}/messages`)
      .send({ message: 'ciao' })
      .buffer(true)
      .parse((res, done) => {
        let text = '';
        res.on('data', (chunk: Buffer) => (text += chunk.toString()));
        res.on('end', () => done(null, text));
      });

    const events = parseFrames(response.body as string);
    expect(events.at(-1)).toMatchObject({ type: 'error', code: 'LLM_UNAVAILABLE' });
  });
});
