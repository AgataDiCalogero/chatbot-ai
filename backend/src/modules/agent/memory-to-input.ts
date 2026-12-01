import type { ResponseInputItem } from 'openai/resources/responses/responses';
import type { MemoryItem } from '../memory/memory.types.ts';

/** Traduce la memoria nostra negli item di input della Responses API. */
export function toInputItem(item: MemoryItem): ResponseInputItem {
  switch (item.kind) {
    case 'user':
      return { role: 'user', content: item.content };
    case 'assistant':
      return { role: 'assistant', content: item.content };
    case 'tool_call':
      return {
        type: 'function_call',
        call_id: item.callId,
        name: item.name,
        arguments: item.arguments,
      };
    case 'tool_result':
      return { type: 'function_call_output', call_id: item.callId, output: item.output };
  }
}
