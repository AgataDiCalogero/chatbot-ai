import { z } from 'zod';

/**
 * Sottoinsieme della risposta di `complexSearch` con `addRecipeInformation` e `fillIngredients`.
 * Spoonacular è un confine esterno: si valida, e i campi non garantiti sono opzionali.
 * I campi non elencati vengono ignorati.
 */
const IngredientSchema = z.object({
  name: z.string().optional(),
  original: z.string().optional(),
});

const InstructionStepSchema = z.object({
  number: z.number(),
  step: z.string(),
});

const AnalyzedInstructionSchema = z.object({
  name: z.string().optional(),
  steps: z.array(InstructionStepSchema).default([]),
});

export const SpoonacularRecipeSchema = z.object({
  id: z.number().int().positive(),
  title: z.string().min(1),
  summary: z.string().default(''),
  image: z.string().nullish(),
  sourceUrl: z.string().nullish(),
  readyInMinutes: z.number().nullish(),
  servings: z.number().nullish(),
  vegan: z.boolean().default(false),
  vegetarian: z.boolean().default(false),
  glutenFree: z.boolean().default(false),
  dairyFree: z.boolean().default(false),
  dishTypes: z.array(z.string()).default([]),
  cuisines: z.array(z.string()).default([]),
  diets: z.array(z.string()).default([]),
  extendedIngredients: z.array(IngredientSchema).default([]),
  analyzedInstructions: z.array(AnalyzedInstructionSchema).default([]),
  instructions: z.string().nullish(),
});

export const SpoonacularSearchResponseSchema = z.object({
  results: z.array(SpoonacularRecipeSchema),
  offset: z.number().int().nonnegative(),
  number: z.number().int().nonnegative(),
  totalResults: z.number().int().nonnegative(),
});

export type SpoonacularRecipe = z.infer<typeof SpoonacularRecipeSchema>;
export type SpoonacularSearchResponse = z.infer<typeof SpoonacularSearchResponseSchema>;
