import { CHAT_LIMITS, LLM } from '../../config/constants.ts';
import { AppError } from '../../shared/errors/app-error.ts';
import { toLlmAppError } from './openai-errors.ts';
import type {
  FunctionTool,
  ResponseCreateParamsStreaming,
  ResponseInputItem,
  ResponseStreamEvent,
} from 'openai/resources/responses/responses';
import type { OpenAI } from './openai-client.ts';

/** Ciò che l'agent loop vuole sapere di uno stream, senza conoscere gli eventi dell'SDK. */
export type LlmChunk =
  | { type: 'text_delta'; delta: string }
  | { type: 'function_call'; callId: string; name: string; arguments: string };

export interface LlmTurnRequest {
  instructions: string;
  input: ResponseInputItem[];
  tools: readonly FunctionTool[];
  /** `none` nell'ultima iterazione consentita: il modello deve rispondere a parole. */
  toolChoice: 'auto' | 'none';
  signal: AbortSignal;
}

export interface LlmStream {
  streamTurn(request: LlmTurnRequest): AsyncGenerator<LlmChunk>;
}

function toChunk(event: ResponseStreamEvent): LlmChunk | null {
  if (event.type === 'response.output_text.delta') {
    return { type: 'text_delta', delta: event.delta };
  }
  if (event.type === 'response.output_item.done' && event.item.type === 'function_call') {
    const { call_id, name, arguments: args } = event.item;
    return { type: 'function_call', callId: call_id, name, arguments: args };
  }
  if (event.type === 'response.failed' || event.type === 'error') {
    throw new AppError('LLM_UNAVAILABLE', { detail: 'OpenAI: stream fallito' });
  }
  if (event.type === 'response.incomplete') {
    const reason = event.response.incomplete_details?.reason ?? 'sconosciuto';
    throw new AppError('LLM_UNAVAILABLE', { detail: `OpenAI: risposta incompleta (${reason})` });
  }
  return null;
}

/**
 * Responses API in streaming con `store: false`: la memoria è nostra (decisione 8).
 * I token di ragionamento dei modelli gpt-5 contano nel limite di output: per questo lo sforzo
 * è basso e una risposta incompleta è un errore, non un testo vuoto.
 * Gli errori dell'SDK diventano AppError, l'abort del client interrompe la richiesta.
 */
function toCreateParams(model: string, request: LlmTurnRequest): ResponseCreateParamsStreaming {
  return {
    model,
    instructions: request.instructions,
    input: request.input,
    tools: [...request.tools],
    tool_choice: request.toolChoice,
    parallel_tool_calls: false,
    store: false,
    max_output_tokens: CHAT_LIMITS.MAX_OUTPUT_TOKENS,
    reasoning: { effort: LLM.REASONING_EFFORT },
    stream: true,
  };
}

export function createResponsesStream(openai: OpenAI, model: string): LlmStream {
  return {
    async *streamTurn(request) {
      try {
        const stream = await openai.responses.create(toCreateParams(model, request), {
          signal: request.signal,
        });
        for await (const event of stream) {
          const chunk = toChunk(event);
          if (chunk) {
            yield chunk;
          }
        }
      } catch (error) {
        throw toLlmAppError(error);
      }
    },
  };
}
