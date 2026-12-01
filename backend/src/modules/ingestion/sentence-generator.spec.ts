import { describe, expect, it } from 'vitest';
import { createSentenceGenerator } from './sentence-generator.ts';
import type { OpenAI } from '../../infrastructure/openai/openai-client.ts';
import type { NormalizedRecipe } from './ingestion.types.ts';

function makeRecipe(id: number): NormalizedRecipe {
  return {
    id,
    title: `Recipe ${id}`,
    summary: 'A summary.',
    sourceUrl: null,
    imageUrl: null,
    readyInMinutes: 10,
    servings: 2,
    vegan: true,
    vegetarian: true,
    glutenFree: false,
    dairyFree: true,
    dishTypes: ['main course'],
    cuisines: [],
    tags: [],
    ingredients: ['1 cup rice'],
    instructions: ['Cook.'],
  };
}

/** Finto client: restituisce solo il campo `output_parsed`, il solo che il generatore legge. */
function fakeOpenAI(outputParsed: unknown): OpenAI {
  return {
    responses: { parse: async () => ({ output_parsed: outputParsed }) },
  } as unknown as OpenAI;
}

describe('createSentenceGenerator', () => {
  it('restituisce una frase per id', async () => {
    const generator = createSentenceGenerator(
      fakeOpenAI({
        sentences: [
          { id: 1, sentence: 'First. ' },
          { id: 2, sentence: 'Second.' },
        ],
      }),
      'model',
    );

    const result = await generator.generate([makeRecipe(1), makeRecipe(2)]);

    expect(result.get(1)).toBe('First.');
    expect(result.get(2)).toBe('Second.');
  });

  it('fallisce se il modello salta una ricetta', async () => {
    const generator = createSentenceGenerator(
      fakeOpenAI({ sentences: [{ id: 1, sentence: 'Only one.' }] }),
      'model',
    );

    await expect(generator.generate([makeRecipe(1), makeRecipe(2)])).rejects.toMatchObject({
      code: 'LLM_UNAVAILABLE',
      message: expect.stringContaining('2'),
    });
  });

  it('non chiama il modello con una lista vuota', async () => {
    const generator = createSentenceGenerator(fakeOpenAI(null), 'model');

    await expect(generator.generate([])).resolves.toEqual(new Map());
  });
});
