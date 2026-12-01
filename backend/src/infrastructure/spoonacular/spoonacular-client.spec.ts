import { describe, expect, it } from 'vitest';
import { createSpoonacularClient } from './spoonacular-client.ts';
import { AppError } from '../../shared/errors/app-error.ts';

const EMPTY_PAGE = { results: [], offset: 0, number: 10, totalResults: 0 };

function fakeFetch(status: number, body: unknown): typeof fetch {
  return async () => new Response(JSON.stringify(body), { status });
}

describe('createSpoonacularClient', () => {
  it('chiede ricette vegetariane complete e valida la risposta', async () => {
    let calledUrl = '';
    const fetchFn: typeof fetch = async (input) => {
      calledUrl = String(input);
      return new Response(JSON.stringify(EMPTY_PAGE), { status: 200 });
    };
    const client = createSpoonacularClient({ apiKey: 'k', fetchFn });

    const page = await client.searchPlantBased({ offset: 0, number: 10 });

    expect(page.totalResults).toBe(0);
    const url = new URL(calledUrl);
    expect(url.searchParams.get('diet')).toBe('vegetarian');
    expect(url.searchParams.get('addRecipeInformation')).toBe('true');
    expect(url.searchParams.get('fillIngredients')).toBe('true');
    expect(url.searchParams.get('instructionsRequired')).toBe('true');
    expect(url.searchParams.get('offset')).toBe('0');
  });

  it('segnala la quota esaurita su 402', async () => {
    const client = createSpoonacularClient({ apiKey: 'k', fetchFn: fakeFetch(402, {}) });

    await expect(client.searchPlantBased({ offset: 0, number: 1 })).rejects.toMatchObject({
      code: 'INTERNAL_ERROR',
      message: expect.stringContaining('quota'),
    });
  });

  it('rifiuta una risposta in formato inatteso', async () => {
    const client = createSpoonacularClient({ apiKey: 'k', fetchFn: fakeFetch(200, { nope: 1 }) });

    await expect(client.searchPlantBased({ offset: 0, number: 1 })).rejects.toBeInstanceOf(
      AppError,
    );
  });
});
