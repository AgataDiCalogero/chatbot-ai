import { zodTextFormat } from 'openai/helpers/zod';
import { z } from 'zod';
import { AppError } from '../../shared/errors/app-error.ts';
import { toLlmAppError } from '../../infrastructure/openai/openai-errors.ts';
import type { OpenAI } from '../../infrastructure/openai/openai-client.ts';
import type { NormalizedRecipe } from './ingestion.types.ts';

const MAX_INGREDIENTS_IN_PROMPT = 12;

const SentencesSchema = z.object({
  sentences: z.array(
    z.object({
      id: z.number().int(),
      sentence: z.string().min(1),
    }),
  ),
});

const INSTRUCTIONS = [
  'You write one characteristic sentence per recipe for a semantic search index.',
  'Each sentence is in English, 25 to 45 words, and describes what the dish is,',
  'its main ingredients, flavour profile, texture, cooking method, occasion and',
  'dietary traits (vegan, gluten-free, dairy-free) when relevant.',
  'Do not mention the recipe title verbatim. Return exactly one sentence per id.',
].join(' ');

export interface SentenceGenerator {
  /** Una frase per ricetta, indicizzata per id. Lancia se il modello ne salta una. */
  generate(recipes: readonly NormalizedRecipe[]): Promise<Map<number, string>>;
}

function describeRecipe(recipe: NormalizedRecipe): string {
  const ingredients = recipe.ingredients.slice(0, MAX_INGREDIENTS_IN_PROMPT).join('; ');
  const traits = [
    recipe.vegan ? 'vegan' : 'vegetarian',
    recipe.glutenFree ? 'gluten-free' : null,
    recipe.dairyFree ? 'dairy-free' : null,
  ].filter((trait): trait is string => trait !== null);

  return [
    `id: ${recipe.id}`,
    `title: ${recipe.title}`,
    `dish types: ${recipe.dishTypes.join(', ') || 'unknown'}`,
    `cuisines: ${recipe.cuisines.join(', ') || 'unknown'}`,
    `traits: ${traits.join(', ')}`,
    `ingredients: ${ingredients}`,
    `summary: ${recipe.summary}`,
  ].join('\n');
}

function toMap(recipes: readonly NormalizedRecipe[], parsed: z.infer<typeof SentencesSchema>) {
  const byId = new Map(parsed.sentences.map((item) => [item.id, item.sentence.trim()]));
  const missing = recipes.filter((recipe) => !byId.get(recipe.id));
  if (missing.length > 0) {
    throw new AppError('LLM_UNAVAILABLE', {
      detail: `OpenAI: frase mancante per le ricette ${missing.map((r) => r.id).join(', ')}`,
    });
  }
  return byId;
}

/** Structured output: lo schema zod vincola la risposta, poi si verifica che copra tutti gli id. */
export function createSentenceGenerator(openai: OpenAI, model: string): SentenceGenerator {
  return {
    async generate(recipes) {
      if (recipes.length === 0) {
        return new Map();
      }

      let parsed: z.infer<typeof SentencesSchema> | null;
      try {
        const response = await openai.responses.parse({
          model,
          instructions: INSTRUCTIONS,
          input: recipes.map(describeRecipe).join('\n\n'),
          text: { format: zodTextFormat(SentencesSchema, 'recipe_sentences') },
        });
        parsed = response.output_parsed;
      } catch (error) {
        throw toLlmAppError(error);
      }

      if (!parsed) {
        throw new AppError('LLM_UNAVAILABLE', { detail: 'OpenAI: risposta senza JSON' });
      }
      return toMap(recipes, parsed);
    },
  };
}
