import { zodResponsesFunction } from 'openai/helpers/zod';
import { RAG } from '../../config/constants.ts';
import { AppError } from '../../shared/errors/app-error.ts';
import { RecipeDetailsArgsSchema, SearchCriteriaSchema } from './search-criteria.schema.ts';
import type { RecipeCardDto, ToolActivity, ToolName } from '@planty-chef/contracts';
import type { FunctionTool } from 'openai/resources/responses/responses';
import type { ScoredRecipe } from './recipe-search.repository.ts';
import type { RecipeSearchService } from './recipe-search.service.ts';

/** Esito di un tool: attività da annunciare in UI, schede per le card, testo per l'LLM. */
export interface ToolOutcome {
  activity: ToolActivity;
  recipes: RecipeCardDto[];
  /** Ciò che torna al modello come `function_call_output`. */
  output: string;
}

export interface RecipeToolExecutor {
  readonly definitions: readonly FunctionTool[];
  execute(name: ToolName, rawArguments: string): Promise<ToolOutcome>;
}

const SEARCH_TOOL = zodResponsesFunction({
  name: 'searchRecipes',
  description:
    'Search the plant-based recipe database. Call it only once you know what the user wants: ' +
    'the query is a short English description of the dish; diet, intolerances, dishType, ' +
    'maxReadyTime and excludeIngredients are hard filters. Returns up to 3 compact recipes.',
  parameters: SearchCriteriaSchema,
});

const DETAILS_TOOL = zodResponsesFunction({
  name: 'getRecipeDetails',
  description:
    'Return ingredients and step-by-step instructions of one recipe already shown to the user.',
  parameters: RecipeDetailsArgsSchema,
});

/** Gli argomenti arrivano dall'LLM come stringa JSON: sono input non fidato e si rivalidano. */
function parseArguments<T>(
  schema: { safeParse(value: unknown): { success: true; data: T } | { success: false } },
  raw: string,
): T {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch (error) {
    throw new AppError('LLM_UNAVAILABLE', { detail: 'tool: argomenti non JSON', cause: error });
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    throw new AppError('LLM_UNAVAILABLE', { detail: 'tool: argomenti non validi' });
  }
  return parsed.data;
}

/** Riassunto dei risultati: il modello propone solo affinamenti coerenti con ciò che ha mostrato. */
function summarize(scored: readonly ScoredRecipe[]): Record<string, unknown> {
  const recipes = scored.map((item) => item.card);
  const times = recipes
    .map((recipe) => recipe.readyInMinutes)
    .filter((minutes): minutes is number => minutes !== null);
  return {
    count: recipes.length,
    alternativeCount: scored.filter((item) => item.distance > RAG.WEAK_MATCH_DISTANCE).length,
    minReadyInMinutes: times.length > 0 ? Math.min(...times) : null,
    maxReadyInMinutes: times.length > 0 ? Math.max(...times) : null,
    veganCount: recipes.filter((recipe) => recipe.vegan).length,
    glutenFreeCount: recipes.filter((recipe) => recipe.glutenFree).length,
    dairyFreeCount: recipes.filter((recipe) => recipe.dairyFree).length,
    note:
      'fit "alternative" means the recipe is only related to the request, not the dish asked for: ' +
      'present it as an alternative and say plainly that the requested dish is not available.',
  };
}

/** Al modello vanno solo i campi utili a rispondere, mai gli embedding o i summary interi. */
function describeForModel(scored: readonly ScoredRecipe[]): string {
  if (scored.length === 0) {
    return 'No matching recipes found. Tell the user and search again relaxing one constraint.';
  }
  const items = scored.map(({ card, distance }) => ({
    id: card.id,
    title: card.title,
    fit: distance > RAG.WEAK_MATCH_DISTANCE ? 'alternative' : 'match',
    summary: card.summary,
    readyInMinutes: card.readyInMinutes,
    servings: card.servings,
    vegan: card.vegan,
    glutenFree: card.glutenFree,
    dairyFree: card.dairyFree,
  }));
  return JSON.stringify({ summary: summarize(scored), recipes: items });
}

export function createRecipeToolExecutor(search: RecipeSearchService): RecipeToolExecutor {
  return {
    definitions: [SEARCH_TOOL, DETAILS_TOOL],

    async execute(name, rawArguments) {
      if (name === 'searchRecipes') {
        const criteria = parseArguments(SearchCriteriaSchema, rawArguments);
        const scored = await search.search(criteria);
        const recipes = scored.map((item) => item.card);
        return { activity: { tool: name, criteria }, recipes, output: describeForModel(scored) };
      }

      const { recipeId } = parseArguments(RecipeDetailsArgsSchema, rawArguments);
      const recipe = await search.getDetails(recipeId);
      const recipes = recipe ? [recipe] : [];
      const output = recipe
        ? JSON.stringify({ id: recipe.id, title: recipe.title, ...recipe.details })
        : 'Recipe not found: ask the user to pick one of the recipes already shown.';
      return { activity: { tool: name, recipeId }, recipes, output };
    },
  };
}
