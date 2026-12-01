import { z } from 'zod';
import type { DishType, RecipeSearchCriteria } from '@planty-chef/contracts';

const DISH_TYPES = [
  'main course',
  'side dish',
  'dessert',
  'appetizer',
  'salad',
  'breakfast',
  'soup',
  'snack',
  'beverage',
] as const satisfies readonly DishType[];

const MAX_QUERY_LENGTH = 200;
const MAX_LIST_ITEMS = 10;
const MAX_READY_TIME_MINUTES = 600;

/**
 * Argomenti del tool `searchRecipes`. Tutti i campi sono obbligatori (nullable) perché
 * lo structured output in modalità strict non ammette proprietà opzionali.
 */
export const SearchCriteriaSchema = z.object({
  query: z.string().trim().min(1).max(MAX_QUERY_LENGTH),
  diet: z.enum(['vegan', 'vegetarian']).nullable(),
  intolerances: z.array(z.enum(['gluten', 'dairy'])).max(MAX_LIST_ITEMS),
  dishType: z.enum(DISH_TYPES).nullable(),
  maxReadyTime: z.number().int().min(1).max(MAX_READY_TIME_MINUTES).nullable(),
  excludeIngredients: z.array(z.string().trim().min(1)).max(MAX_LIST_ITEMS),
}) satisfies z.ZodType<RecipeSearchCriteria>;

/** Argomenti del tool `getRecipeDetails`. */
export const RecipeDetailsArgsSchema = z.object({
  recipeId: z.number().int().positive(),
});

export type SearchCriteria = z.infer<typeof SearchCriteriaSchema>;
export type RecipeDetailsArgs = z.infer<typeof RecipeDetailsArgsSchema>;
