import { describe, expect, it } from 'vitest';
import { mapSpoonacularRecipe, stripHtml } from './recipe.mapper.ts';
import type { SpoonacularRecipe } from '../../infrastructure/spoonacular/spoonacular.schemas.ts';

function makeRecipe(overrides: Partial<SpoonacularRecipe> = {}): SpoonacularRecipe {
  return {
    id: 42,
    title: '  Lentil Soup ',
    summary: '<b>Lentil Soup</b> is a <a href="https://x">vegan</a> dish&nbsp;&amp; cheap.',
    image: 'https://img/42.jpg',
    sourceUrl: '',
    readyInMinutes: 30,
    servings: 4,
    vegan: true,
    vegetarian: true,
    glutenFree: true,
    dairyFree: true,
    dishTypes: ['soup', 'Soup', ' main course '],
    cuisines: [],
    diets: ['vegan', 'gluten free'],
    extendedIngredients: [
      { name: 'lentils', original: '1 cup lentils' },
      { name: 'onion' },
      { name: 'lentils', original: '1 cup  lentils' },
      { name: '', original: '  ' },
    ],
    analyzedInstructions: [
      {
        name: '',
        steps: [
          { number: 2, step: 'Simmer 20 minutes.' },
          { number: 1, step: ' Chop the onion. ' },
        ],
      },
    ],
    instructions: null,
    ...overrides,
  };
}

describe('stripHtml', () => {
  it('toglie i tag, decodifica le entità e compatta gli spazi', () => {
    expect(stripHtml('<p>Hello&nbsp;<i>world</i>  &amp; you</p>')).toBe('Hello world & you');
  });
});

describe('mapSpoonacularRecipe', () => {
  it('normalizza testo, URL e liste', () => {
    const recipe = mapSpoonacularRecipe(makeRecipe());

    expect(recipe.title).toBe('Lentil Soup');
    expect(recipe.summary).toBe('Lentil Soup is a vegan dish & cheap.');
    expect(recipe.sourceUrl).toBeNull();
    expect(recipe.imageUrl).toBe('https://img/42.jpg');
    expect(recipe.dishTypes).toEqual(['soup', 'main course']);
    expect(recipe.tags).toEqual(['vegan', 'gluten free']);
  });

  it('usa la riga completa degli ingredienti, ripiega sul nome e scarta vuoti e doppioni', () => {
    const recipe = mapSpoonacularRecipe(makeRecipe());

    expect(recipe.ingredients).toEqual(['1 cup lentils', 'onion']);
  });

  it('ordina i passi per numero e li ripulisce', () => {
    const recipe = mapSpoonacularRecipe(makeRecipe());

    expect(recipe.instructions).toEqual(['Chop the onion.', 'Simmer 20 minutes.']);
  });

  it('ripiega sul testo libero quando mancano le istruzioni analizzate', () => {
    const recipe = mapSpoonacularRecipe(
      makeRecipe({ analyzedInstructions: [], instructions: '<p>Mix.</p>\nBake.' }),
    );

    expect(recipe.instructions).toEqual(['Mix.', 'Bake.']);
  });

  it('mette a null i campi numerici assenti', () => {
    const recipe = mapSpoonacularRecipe(makeRecipe({ readyInMinutes: null, servings: undefined }));

    expect(recipe.readyInMinutes).toBeNull();
    expect(recipe.servings).toBeNull();
  });
});
