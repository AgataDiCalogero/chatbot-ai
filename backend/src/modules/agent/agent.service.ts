import { CHAT_LIMITS } from '../../config/constants.ts';
import { AppError } from '../../shared/errors/app-error.ts';
import { toInputItem } from './memory-to-input.ts';
import { SYSTEM_PROMPT } from './system-prompt.ts';
import type { ChatStreamEvent, RecipeCardDto, ToolName } from '@planty-chef/contracts';
import type { LlmChunk, LlmStream } from '../../infrastructure/openai/responses-stream.ts';
import type { Logger } from '../../shared/logger.ts';
import type { MemoryService } from '../memory/memory.service.ts';
import type { MemoryItem } from '../memory/memory.types.ts';
import type { RecipeToolExecutor } from '../rag/recipe-tools.ts';

export interface AgentDependencies {
  llm: LlmStream;
  tools: RecipeToolExecutor;
  memory: MemoryService;
  logger: Logger;
}

export interface AgentTurn {
  conversationId: string;
  message: string;
  /** Riceve gli eventi man mano: la rotta li scrive sullo stream SSE. */
  emit(event: ChatStreamEvent): void;
  signal: AbortSignal;
}

export interface AgentService {
  /** Un turno completo: dal messaggio utente all'evento `done`, memoria aggiornata. */
  runTurn(turn: AgentTurn): Promise<void>;
}

interface TurnState {
  items: MemoryItem[];
  text: string;
  recipes: RecipeCardDto[];
}

function isToolName(name: string): name is ToolName {
  return name === 'searchRecipes' || name === 'getRecipeDetails';
}

async function handleFunctionCall(
  deps: AgentDependencies,
  turn: AgentTurn,
  state: TurnState,
  chunk: Extract<LlmChunk, { type: 'function_call' }>,
): Promise<void> {
  if (!isToolName(chunk.name)) {
    throw new AppError('LLM_UNAVAILABLE', { detail: `tool sconosciuto: ${chunk.name}` });
  }
  const outcome = await deps.tools.execute(chunk.name, chunk.arguments);
  turn.emit({ type: 'tool_start', ...outcome.activity });
  if (outcome.recipes.length > 0) {
    turn.emit({ type: 'recipes', recipes: outcome.recipes });
    // Le card mostrate sono quelle dell'ultimo tool: una seconda ricerca sostituisce la prima.
    state.recipes = outcome.recipes;
  }
  state.items.push(
    { kind: 'tool_call', callId: chunk.callId, name: chunk.name, arguments: chunk.arguments },
    { kind: 'tool_result', callId: chunk.callId, output: outcome.output },
  );
}

/** Una chiamata all'LLM; restituisce true se il modello ha chiesto un tool e serve un altro giro. */
async function runIteration(
  deps: AgentDependencies,
  turn: AgentTurn,
  state: TurnState,
  history: MemoryItem[],
  toolChoice: 'auto' | 'none',
): Promise<boolean> {
  let calledTool = false;
  const stream = deps.llm.streamTurn({
    instructions: SYSTEM_PROMPT,
    input: [...history, ...state.items].map(toInputItem),
    tools: deps.tools.definitions,
    toolChoice,
    signal: turn.signal,
  });

  for await (const chunk of stream) {
    if (chunk.type === 'text_delta') {
      state.text += chunk.delta;
      turn.emit({ type: 'text_delta', delta: chunk.delta });
    } else {
      calledTool = true;
      await handleFunctionCall(deps, turn, state, chunk);
    }
  }
  return calledTool;
}

/**
 * Agent loop: l'LLM decide se chiamare un tool; il backend lo esegue e reimmette il risultato,
 * fino alla risposta testuale o al limite di iterazioni (l'ultima è senza tool).
 */
export function createAgentService(deps: AgentDependencies): AgentService {
  return {
    async runTurn(turn) {
      const history = await deps.memory.loadWindow(turn.conversationId);
      const state: TurnState = {
        items: [{ kind: 'user', content: turn.message }],
        text: '',
        recipes: [],
      };

      for (let iteration = 1; iteration <= CHAT_LIMITS.MAX_TOOL_ITERATIONS; iteration += 1) {
        const last = iteration === CHAT_LIMITS.MAX_TOOL_ITERATIONS;
        const again = await runIteration(deps, turn, state, history, last ? 'none' : 'auto');
        if (!again) {
          break;
        }
      }

      if (state.text.trim() === '') {
        throw new AppError('LLM_UNAVAILABLE', { detail: 'OpenAI: risposta senza testo' });
      }
      state.items.push({ kind: 'assistant', content: state.text, recipes: state.recipes });
      const stored = await deps.memory.append(turn.conversationId, state.items);
      const messageId = stored.at(-1)?.id ?? '';
      deps.logger.info(
        { conversationId: turn.conversationId, items: stored.length },
        'turno salvato',
      );
      turn.emit({ type: 'done', messageId });
    },
  };
}
