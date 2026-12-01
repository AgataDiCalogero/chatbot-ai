import type { SpoonacularRecipe } from '../../infrastructure/spoonacular/spoonacular.schemas.ts';
import type { NormalizedRecipe } from './ingestion.types.ts';

const HTML_TAG = /<[^>]+>/g;
const HTML_ENTITY = /&[a-z#0-9]+;/g;
const WHITESPACE = /\s+/g;
const ENTITIES: Readonly<Record<string, string>> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&nbsp;': ' ',
};

/** Il summary di Spoonacular è HTML con link: in chat e nelle card serve solo testo. */
export function stripHtml(html: string): string {
  const text = html.replace(HTML_TAG, ' ');
  const decoded = text.replace(HTML_ENTITY, (entity) => ENTITIES[entity] ?? entity);
  return decoded.replace(WHITESPACE, ' ').trim();
}

/** Compatta gli spazi, scarta le voci vuote e i doppioni (senza distinguere le maiuscole). */
function cleanList(values: readonly (string | undefined)[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    const cleaned = value?.replace(WHITESPACE, ' ').trim() ?? '';
    const key = cleaned.toLowerCase();
    if (cleaned && !seen.has(key)) {
      seen.add(key);
      result.push(cleaned);
    }
  }
  return result;
}

/** Preferisce la riga completa ("2 cups flour"); ripiega sul nome se manca. */
function mapIngredients(recipe: SpoonacularRecipe): string[] {
  return cleanList(recipe.extendedIngredients.map((item) => item.original ?? item.name));
}

/**
 * Le istruzioni analizzate possono avere più sezioni (es. "salsa", "pasta"): si concatenano
 * nell'ordine dei passi. Se mancano, si ripiega sul testo libero diviso per riga.
 */
function mapInstructions(recipe: SpoonacularRecipe): string[] {
  const steps = recipe.analyzedInstructions.flatMap((section) =>
    [...section.steps].sort((a, b) => a.number - b.number).map((step) => step.step),
  );
  if (steps.length > 0) {
    return cleanList(steps);
  }
  const lines = (recipe.instructions ?? '').split(/\n+/);
  return cleanList(lines.map(stripHtml));
}

function emptyToNull(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? '';
  return trimmed === '' ? null : trimmed;
}

export function mapSpoonacularRecipe(recipe: SpoonacularRecipe): NormalizedRecipe {
  return {
    id: recipe.id,
    title: recipe.title.trim(),
    summary: stripHtml(recipe.summary),
    sourceUrl: emptyToNull(recipe.sourceUrl),
    imageUrl: emptyToNull(recipe.image),
    readyInMinutes: recipe.readyInMinutes ?? null,
    servings: recipe.servings ?? null,
    vegan: recipe.vegan,
    vegetarian: recipe.vegetarian,
    glutenFree: recipe.glutenFree,
    dairyFree: recipe.dairyFree,
    dishTypes: cleanList(recipe.dishTypes),
    cuisines: cleanList(recipe.cuisines),
    tags: cleanList(recipe.diets),
    ingredients: mapIngredients(recipe),
    instructions: mapInstructions(recipe),
  };
}
