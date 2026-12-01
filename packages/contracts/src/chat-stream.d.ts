import type { ErrorCode } from './errors.js';
import type { RecipeCardDto, RecipeSearchCriteria } from './recipe.js';

export type ToolName = 'searchRecipes' | 'getRecipeDetails';

/** Attività di un tool, mostrata nel chip "Ricerca in corso" e annunciata agli screen reader. */
export type ToolActivity =
  | { tool: 'searchRecipes'; criteria: RecipeSearchCriteria }
  | { tool: 'getRecipeDetails'; recipeId: number };

/**
 * Eventi dello stream SSE di POST /api/conversations/:id/messages.
 * Formato sul filo: `data: <json>\n\n`, un evento per frame.
 */
export type ChatStreamEvent =
  | ({ type: 'tool_start' } & ToolActivity)
  | { type: 'recipes'; recipes: RecipeCardDto[] }
  | { type: 'text_delta'; delta: string }
  | { type: 'done'; messageId: string }
  | { type: 'error'; code: ErrorCode; message: string };

export type ChatStreamEventType = ChatStreamEvent['type'];
