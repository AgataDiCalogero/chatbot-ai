import type { RecipeCardDto, ToolName } from '@planty-chef/contracts';

/**
 * Un item della memoria conversazionale. Le chiamate ai tool e i loro risultati vengono
 * salvati perché servono ai follow-up, ma in UI compaiono solo `user` e `assistant`.
 */
export type MemoryItem =
  | { kind: 'user'; content: string }
  | { kind: 'assistant'; content: string; recipes: RecipeCardDto[] }
  | { kind: 'tool_call'; callId: string; name: ToolName; arguments: string }
  | { kind: 'tool_result'; callId: string; output: string };

export type MemoryItemKind = MemoryItem['kind'];

export interface StoredMemoryItem {
  id: string;
  seq: number;
  createdAt: string;
  item: MemoryItem;
}
