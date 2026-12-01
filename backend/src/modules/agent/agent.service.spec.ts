import { createClient } from '@libsql/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CHAT_LIMITS } from '../../config/constants.ts';
import { runMigrations } from '../../infrastructure/db/migrate.ts';
import { createSilentLogger } from '../../shared/testing/silent-logger.ts';
import { createMemoryRepository } from '../memory/memory.repository.ts';
import { createMemoryService } from '../memory/memory.service.ts';
import { createAgentService } from './agent.service.ts';
import type { ChatStreamEvent, RecipeCardDto } from '@planty-chef/contracts';
import type { Client } from '../../infrastructure/db/client.ts';
import type {
  LlmChunk,
  LlmStream,
  LlmTurnRequest,
} from '../../infrastructure/openai/responses-stream.ts';
import type { MemoryService } from '../memory/memory.service.ts';
import type { RecipeToolExecutor } from '../rag/recipe-tools.ts';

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

const CALL: LlmChunk = {
  type: 'function_call',
  callId: 'call_1',
  name: 'searchRecipes',
  arguments: '{"query":"soup"}',
};

/** LLM a copione: una lista di chunk per ogni chiamata, e registra le richieste ricevute. */
function scriptedLlm(script: LlmChunk[][]): LlmStream & { requests: LlmTurnRequest[] } {
  const requests: LlmTurnRequest[] = [];
  return {
    requests,
    async *streamTurn(request) {
      requests.push(request);
      yield* script[requests.length - 1] ?? [];
    },
  };
}

const tools: RecipeToolExecutor = {
  definitions: [],
  async execute(name, rawArguments) {
    return {
      activity: { tool: 'searchRecipes', criteria: JSON.parse(rawArguments) },
      recipes: name === 'searchRecipes' ? [CARD] : [],
      output: '[{"id":1}]',
    };
  },
};

describe('AgentService', () => {
  let db: Client;
  let memory: MemoryService;
  let conversationId: string;

  beforeEach(async () => {
    db = createClient({ url: ':memory:' });
    await runMigrations(db, createSilentLogger());
    memory = createMemoryService(createMemoryRepository(db));
    conversationId = await memory.createConversation();
  });

  afterEach(() => {
    db.close();
  });

  async function run(llm: LlmStream, message = 'ciao'): Promise<ChatStreamEvent[]> {
    const events: ChatStreamEvent[] = [];
    const agent = createAgentService({ llm, tools, memory, logger: createSilentLogger() });
    await agent.runTurn({
      conversationId,
      message,
      emit: (event) => events.push(event),
      signal: new AbortController().signal,
    });
    return events;
  }

  it('richiesta vaga: solo testo e done, senza tool_start', async () => {
    const llm = scriptedLlm([
      [
        { type: 'text_delta', delta: 'Che ' },
        { type: 'text_delta', delta: 'piatto?' },
      ],
    ]);

    const events = await run(llm);

    expect(events.map((e) => e.type)).toEqual(['text_delta', 'text_delta', 'done']);
    const history = await memory.getHistory(conversationId);
    expect(history.messages.map((m) => m.content)).toEqual(['ciao', 'Che piatto?']);
    expect(events.at(-1)).toEqual({ type: 'done', messageId: history.messages[1]?.id });
  });

  it('richiesta completa: tool_start, recipes, text_delta, done e memoria con i tool', async () => {
    const llm = scriptedLlm([[CALL], [{ type: 'text_delta', delta: 'Ecco una zuppa.' }]]);

    const events = await run(llm, 'zuppa vegana veloce');

    expect(events.map((e) => e.type)).toEqual(['tool_start', 'recipes', 'text_delta', 'done']);
    expect(llm.requests[1]?.input.map((item) => ('role' in item ? item.role : item.type))).toEqual([
      'user',
      'function_call',
      'function_call_output',
    ]);
    const window = await memory.loadWindow(conversationId);
    expect(window.map((item) => item.kind)).toEqual([
      'user',
      'tool_call',
      'tool_result',
      'assistant',
    ]);
    expect((await memory.getHistory(conversationId)).messages[1]?.recipes).toEqual([CARD]);
  });

  it('all’ultima iterazione chiede una risposta senza tool', async () => {
    const script: LlmChunk[][] = Array.from({ length: CHAT_LIMITS.MAX_TOOL_ITERATIONS }, () => [
      CALL,
    ]);
    script[CHAT_LIMITS.MAX_TOOL_ITERATIONS - 1] = [{ type: 'text_delta', delta: 'Basta.' }];
    const llm = scriptedLlm(script);

    await run(llm);

    expect(llm.requests).toHaveLength(CHAT_LIMITS.MAX_TOOL_ITERATIONS);
    expect(llm.requests.at(-1)?.toolChoice).toBe('none');
    expect(llm.requests.slice(0, -1).every((r) => r.toolChoice === 'auto')).toBe(true);
  });

  it('passa lo storico precedente al modello', async () => {
    await memory.append(conversationId, [
      { kind: 'user', content: 'prima' },
      { kind: 'assistant', content: 'risposta', recipes: [] },
    ]);
    const llm = scriptedLlm([[{ type: 'text_delta', delta: 'ok' }]]);

    await run(llm, 'dopo');

    expect(llm.requests[0]?.input).toEqual([
      { role: 'user', content: 'prima' },
      { role: 'assistant', content: 'risposta' },
      { role: 'user', content: 'dopo' },
    ]);
  });

  it('rifiuta una risposta senza testo e non la salva', async () => {
    const llm = scriptedLlm([[CALL], []]);

    await expect(run(llm)).rejects.toMatchObject({ code: 'LLM_UNAVAILABLE' });
    expect((await memory.getHistory(conversationId)).messages).toEqual([]);
  });

  it('non salva nulla se l’LLM fallisce', async () => {
    const failing: LlmStream = {
      // eslint-disable-next-line require-yield
      async *streamTurn() {
        throw new Error('boom');
      },
    };

    await expect(run(failing)).rejects.toThrow('boom');
    expect((await memory.getHistory(conversationId)).messages).toEqual([]);
  });
});
