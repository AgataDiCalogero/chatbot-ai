import { describe, expect, it } from 'vitest';
import { createRecipeToolExecutor } from './recipe-tools.ts';
import type { RecipeCardDto } from '@planty-chef/contracts';
import type { RecipeSearchService } from './recipe-search.service.ts';

const CARD: RecipeCardDto = {
  id: 7,
  title: 'Lentil Soup',
  summary: 'Warm.',
  imageUrl: null,
  sourceUrl: null,
  readyInMinutes: 30,
  servings: 4,
  vegan: true,
  glutenFree: true,
  dairyFree: true,
  details: null,
};

const service: RecipeSearchService = {
  async search(criteria) {
    if (criteria.query === 'nothing') return [];
    return [{ card: CARD, distance: criteria.query === 'loose' ? 0.55 : 0.2 }];
  },
  async getDetails(id) {
    return id === 7
      ? { ...CARD, details: { ingredients: ['lentils'], instructions: ['Cook.'] } }
      : null;
  },
};

const SEARCH_ARGS = JSON.stringify({
  query: 'lentil soup',
  diet: 'vegan',
  intolerances: ['gluten'],
  dishType: 'soup',
  maxReadyTime: 30,
  excludeIngredients: [],
});

describe('recipe tools', () => {
  const executor = createRecipeToolExecutor(service);

  it('espone due function tool in modalità strict', () => {
    expect(executor.definitions.map((tool) => tool.name)).toEqual([
      'searchRecipes',
      'getRecipeDetails',
    ]);
    expect(executor.definitions.every((tool) => tool.strict)).toBe(true);
  });

  it('esegue searchRecipes e prepara attività, card e testo per il modello', async () => {
    const outcome = await executor.execute('searchRecipes', SEARCH_ARGS);

    expect(outcome.activity).toMatchObject({ tool: 'searchRecipes', criteria: { diet: 'vegan' } });
    expect(outcome.recipes).toEqual([CARD]);
    expect(outcome.output).toContain('"title":"Lentil Soup"');
    expect(outcome.output).not.toContain('imageUrl');
    const parsed = JSON.parse(outcome.output);
    expect(parsed.summary).toMatchObject({
      count: 1,
      alternativeCount: 0,
      minReadyInMinutes: 30,
      veganCount: 1,
    });
    expect(parsed.recipes[0].fit).toBe('match');
  });

  it('segna come alternative i risultati lontani dalla richiesta', async () => {
    const outcome = await executor.execute(
      'searchRecipes',
      SEARCH_ARGS.replace('lentil soup', 'loose'),
    );

    const parsed = JSON.parse(outcome.output);
    expect(parsed.summary.alternativeCount).toBe(1);
    expect(parsed.recipes[0].fit).toBe('alternative');
    expect(outcome.recipes).toEqual([CARD]);
  });

  it('dice al modello quando non trova nulla', async () => {
    const outcome = await executor.execute(
      'searchRecipes',
      SEARCH_ARGS.replace('lentil soup', 'nothing'),
    );

    expect(outcome.recipes).toEqual([]);
    expect(outcome.output).toContain('No matching recipes');
  });

  it('esegue getRecipeDetails con dettaglio o con id inesistente', async () => {
    const found = await executor.execute('getRecipeDetails', '{"recipeId":7}');
    const missing = await executor.execute('getRecipeDetails', '{"recipeId":8}');

    expect(found.recipes[0]?.details?.ingredients).toEqual(['lentils']);
    expect(found.output).toContain('"instructions":["Cook."]');
    expect(missing.recipes).toEqual([]);
    expect(missing.output).toContain('not found');
  });

  it('rifiuta argomenti non validi o non JSON', async () => {
    await expect(executor.execute('searchRecipes', '{"query":""}')).rejects.toMatchObject({
      code: 'LLM_UNAVAILABLE',
    });
    await expect(executor.execute('getRecipeDetails', 'not json')).rejects.toMatchObject({
      code: 'LLM_UNAVAILABLE',
    });
  });
});
