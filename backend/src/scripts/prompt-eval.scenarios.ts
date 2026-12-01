/** Scenari e controlli della batteria di valutazione del system prompt (decisione 19). */

export type ExpectedTool = 'searchRecipes' | 'getRecipeDetails' | 'none' | 'any';

export interface EvalTurn {
  readonly message: string;
  /** Tool atteso nel turno: `none` se deve rispondere senza cercare, `any` se non conta. */
  readonly expectTool: ExpectedTool;
  /** La ricetta scritta per intero è l'unico caso in cui le righe possono iniziare con un numero. */
  readonly allowNumberedLines?: boolean;
}

export interface EvalScenario {
  readonly name: string;
  readonly turns: readonly EvalTurn[];
}

export interface TurnResult {
  readonly text: string;
  readonly tools: readonly string[];
  readonly failed: boolean;
}

export const SCENARIOS: readonly EvalScenario[] = [
  {
    name: 'burger di ceci',
    turns: [{ message: 'Vorrei un burger di ceci senza glutine', expectTool: 'searchRecipes' }],
  },
  {
    name: 'dolce, dettaglio e ricetta intera',
    turns: [
      { message: 'Un dolce senza glutine', expectTool: 'searchRecipes' },
      { message: 'Dammi ingredienti e procedimento della prima', expectTool: 'getRecipeDetails' },
      { message: 'Scrivimi la ricetta per intero', expectTool: 'any', allowNumberedLines: true },
    ],
  },
  {
    name: 'zuppa veloce',
    turns: [{ message: 'Una zuppa vegana veloce', expectTool: 'searchRecipes' }],
  },
  {
    name: 'richiesta vaga',
    turns: [{ message: 'Ho fame, cosa mi consigli?', expectTool: 'none' }],
  },
  {
    name: 'piatto assente',
    turns: [{ message: 'Vorrei del sushi vegano', expectTool: 'searchRecipes' }],
  },
  {
    name: 'pancake',
    turns: [{ message: 'Pancake per colazione', expectTool: 'searchRecipes' }],
  },
  {
    name: 'risultati rifiutati',
    turns: [
      { message: 'Un primo pronto in 30 minuti', expectTool: 'searchRecipes' },
      { message: 'Non mi convincono, hai altro?', expectTool: 'searchRecipes' },
    ],
  },
];

const MAX_SEARCHES_PER_TURN = 2;

/** Ciò che il prompt vieta di mostrare all'utente. */
const FORBIDDEN_IN_TEXT: readonly { name: string; pattern: RegExp }[] = [
  { name: 'id di una ricetta nel testo', pattern: /\b\d{5,7}\b/ },
  {
    name: 'nomi interni di tool o campi',
    pattern:
      /searchRecipes|getRecipeDetails|dishType|maxReadyTime|excludeIngredients|\bfit\b|\bmatch\b/i,
  },
  { name: 'Markdown', pattern: /\*\*|`|^#{1,6}\s|^\s*[-*•]\s/m },
];

const NUMBERED_LINE = /^\s*\d+[.)]\s/m;

function checkTools(turn: EvalTurn, tools: readonly string[]): string[] {
  const problems: string[] = [];
  const searches = tools.filter((tool) => tool === 'searchRecipes').length;
  if (searches > MAX_SEARCHES_PER_TURN) {
    problems.push(`più di ${MAX_SEARCHES_PER_TURN} ricerche nello stesso turno`);
  }
  if (turn.expectTool === 'none' && tools.length > 0) {
    problems.push('ha usato un tool su una richiesta vaga');
  }
  const required = turn.expectTool === 'none' || turn.expectTool === 'any' ? null : turn.expectTool;
  if (required !== null && !tools.includes(required)) {
    problems.push(`non ha usato ${required}`);
  }
  return problems;
}

/** Elenca i problemi di un turno: lista vuota significa turno pulito. */
export function checkTurn(turn: EvalTurn, result: TurnResult): string[] {
  const problems: string[] = [];
  if (result.failed) problems.push('lo stream si è chiuso con un errore');
  if (result.text.trim() === '') problems.push('risposta senza testo');
  for (const check of FORBIDDEN_IN_TEXT) {
    if (check.pattern.test(result.text)) problems.push(check.name);
  }
  if (turn.allowNumberedLines !== true && NUMBERED_LINE.test(result.text)) {
    problems.push('righe numerate fuori dalla ricetta scritta per intero');
  }
  return [...problems, ...checkTools(turn, result.tools)];
}
