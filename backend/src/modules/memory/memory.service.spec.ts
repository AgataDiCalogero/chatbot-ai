import { createClient } from '@libsql/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CHAT_LIMITS } from '../../config/constants.ts';
import { runMigrations } from '../../infrastructure/db/migrate.ts';
import { createSilentLogger } from '../../shared/testing/silent-logger.ts';
import { createMemoryRepository } from './memory.repository.ts';
import { createMemoryService } from './memory.service.ts';
import type { RecipeCardDto } from '@planty-chef/contracts';
import type { Client } from '../../infrastructure/db/client.ts';
import type { MemoryItem } from './memory.types.ts';
import type { MemoryService } from './memory.service.ts';

const CARD: RecipeCardDto = {
  id: 1,
  title: 'Soup',
  summary: 's',
  imageUrl: null,
  sourceUrl: null,
  readyInMinutes: 10,
  servings: 2,
  vegan: true,
  glutenFree: true,
  dairyFree: true,
  details: null,
};

const TURN: MemoryItem[] = [
  { kind: 'user', content: 'A quick soup' },
  { kind: 'tool_call', callId: 'call_1', name: 'searchRecipes', arguments: '{"query":"soup"}' },
  { kind: 'tool_result', callId: 'call_1', output: '[{"id":1}]' },
  { kind: 'assistant', content: 'Here is a soup.', recipes: [CARD] },
];

describe('MemoryService', () => {
  let db: Client;
  let service: MemoryService;

  beforeEach(async () => {
    db = createClient({ url: ':memory:' });
    await runMigrations(db, createSilentLogger());
    service = createMemoryService(createMemoryRepository(db));
  });

  afterEach(() => {
    db.close();
  });

  it('crea una conversazione e restituisce lo storico visibile con le card', async () => {
    const id = await service.createConversation();
    await service.append(id, TURN);

    const history = await service.getHistory(id);

    expect(history.id).toBe(id);
    expect(history.messages.map((m) => m.role)).toEqual(['user', 'assistant']);
    expect(history.messages[1]?.recipes).toEqual([CARD]);
    expect(history.messages[1]?.id).toEqual(expect.any(String));
  });

  it('ricostruisce la finestra completa, tool compresi, in ordine', async () => {
    const id = await service.createConversation();
    await service.append(id, TURN.slice(0, 2));
    await service.append(id, TURN.slice(2));

    const window = await service.loadWindow(id);

    expect(window).toEqual(TURN);
  });

  it('limita la finestra e non la fa iniziare da un item di tool', async () => {
    const id = await service.createConversation();
    const filler: MemoryItem[] = Array.from({ length: CHAT_LIMITS.HISTORY_WINDOW }, (_, i) => ({
      kind: 'user',
      content: `m${i}`,
    }));
    await service.append(id, [...filler, ...TURN]);

    const window = await service.loadWindow(id);

    expect(window.length).toBeLessThanOrEqual(CHAT_LIMITS.HISTORY_WINDOW);
    expect(window[0]?.kind).toBe('user');
    expect(window.at(-1)).toEqual(TURN.at(-1));
  });

  it('risponde CONVERSATION_NOT_FOUND su un id sconosciuto', async () => {
    await expect(service.getHistory('nope')).rejects.toMatchObject({
      code: 'CONVERSATION_NOT_FOUND',
    });
    await expect(service.loadWindow('nope')).rejects.toMatchObject({
      code: 'CONVERSATION_NOT_FOUND',
    });
    await expect(service.append('nope', TURN)).rejects.toMatchObject({
      code: 'CONVERSATION_NOT_FOUND',
    });
  });

  it('isola le conversazioni tra loro', async () => {
    const a = await service.createConversation();
    const b = await service.createConversation();
    await service.append(a, TURN);

    expect((await service.getHistory(b)).messages).toEqual([]);
  });
});
