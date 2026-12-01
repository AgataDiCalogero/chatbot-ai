import type { InStatement, InValue } from '@libsql/client';
import type { RecipeCardDto, ToolName } from '@planty-chef/contracts';
import type { MemoryItem, StoredMemoryItem } from './memory.types.ts';

type Row = Record<string, InValue | undefined>;

/** `content` ospita il testo, `payload` il resto (card, argomenti e output dei tool) in JSON. */
function toColumns(item: MemoryItem): { content: string | null; payload: string | null } {
  switch (item.kind) {
    case 'user':
      return { content: item.content, payload: null };
    case 'assistant':
      return { content: item.content, payload: JSON.stringify({ recipes: item.recipes }) };
    case 'tool_call':
      return {
        content: null,
        payload: JSON.stringify({ callId: item.callId, name: item.name, args: item.arguments }),
      };
    case 'tool_result':
      return {
        content: null,
        payload: JSON.stringify({ callId: item.callId, output: item.output }),
      };
  }
}

export function toInsertStatement(conversationId: string, entry: StoredMemoryItem): InStatement {
  const columns = toColumns(entry.item);
  return {
    sql: `INSERT INTO messages (id, conversation_id, seq, kind, content, payload, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)`,
    args: [
      entry.id,
      conversationId,
      entry.seq,
      entry.item.kind,
      columns.content,
      columns.payload,
      entry.createdAt,
    ],
  };
}

function toItem(row: Row): MemoryItem {
  const content = row.content === null || row.content === undefined ? '' : String(row.content);
  const payload = row.payload ? (JSON.parse(String(row.payload)) as Record<string, unknown>) : {};
  switch (String(row.kind)) {
    case 'user':
      return { kind: 'user', content };
    case 'assistant':
      return { kind: 'assistant', content, recipes: (payload.recipes ?? []) as RecipeCardDto[] };
    case 'tool_call':
      return {
        kind: 'tool_call',
        callId: String(payload.callId),
        name: payload.name as ToolName,
        arguments: String(payload.args),
      };
    default:
      return {
        kind: 'tool_result',
        callId: String(payload.callId),
        output: String(payload.output),
      };
  }
}

export function toStoredItem(row: Row): StoredMemoryItem {
  return {
    id: String(row.id),
    seq: Number(row.seq),
    createdAt: String(row.created_at),
    item: toItem(row),
  };
}
