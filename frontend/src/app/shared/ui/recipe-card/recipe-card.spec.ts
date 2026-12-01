import { TestBed } from '@angular/core/testing';
import { RecipeCard } from './recipe-card';
import type { RecipeCardDto } from '@planty-chef/contracts';

const BASE: RecipeCardDto = {
  id: 1,
  title: 'Lentil soup',
  summary: 'Warm and quick.',
  imageUrl: 'https://img.example/1.jpg',
  sourceUrl: 'https://example.com/lentil-soup',
  readyInMinutes: 25,
  servings: 4,
  vegan: true,
  glutenFree: true,
  dairyFree: false,
  details: null,
};

describe('RecipeCard', () => {
  async function render(recipe: RecipeCardDto) {
    await TestBed.configureTestingModule({ imports: [RecipeCard] }).compileComponents();
    const fixture = TestBed.createComponent(RecipeCard);
    fixture.componentRef.setInput('recipe', recipe);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('mostra immagine decorativa, meta, tag e link alla fonte', async () => {
    const el = await render(BASE);
    const img = el.querySelector('img');
    const link = el.querySelector('a.card__source');

    expect(img?.getAttribute('src')).toBe(BASE.imageUrl);
    expect(img?.getAttribute('alt')).toBe('');
    expect(el.querySelector('h2')?.textContent).toBe('Lentil soup');
    expect(el.querySelector('.card__meta')?.textContent).toBe('25 min · 4 porzioni');
    const tags = [...el.querySelectorAll('.card__tag')].map((t) => t.textContent?.trim());
    expect(tags).toEqual(['vegana', 'senza glutine']);
    expect(link?.getAttribute('href')).toBe(BASE.sourceUrl);
    expect(link?.getAttribute('rel')).toBe('noopener noreferrer');
    expect(link?.textContent).toContain('Ricetta originale');
    expect(link?.textContent).toContain('(si apre in una nuova scheda)');
    expect(el.querySelector('.card__details')).toBeNull();
  });

  it('senza immagine, fonte e numeri non rende img, link né meta', async () => {
    const el = await render({
      ...BASE,
      imageUrl: null,
      sourceUrl: null,
      readyInMinutes: null,
      servings: null,
      vegan: false,
      glutenFree: false,
    });

    expect(el.querySelector('img')).toBeNull();
    expect(el.querySelector('.card__image--empty')).not.toBeNull();
    expect(el.querySelector('a')).toBeNull();
    expect(el.querySelector('.card__meta')).toBeNull();
    const tags = [...el.querySelectorAll('.card__tag')].map((t) => t.textContent?.trim());
    expect(tags).toEqual(['vegetariana']);
  });

  it('con il dettaglio elenca ingredienti e passi in ordine', async () => {
    const el = await render({
      ...BASE,
      details: { ingredients: ['1 cup lentils', '2 carrots'], instructions: ['Boil.', 'Serve.'] },
    });

    const ingredients = [...el.querySelectorAll('.card__list:not(.card__list--steps) li')];
    const steps = [...el.querySelectorAll('.card__list--steps li')];
    expect(ingredients.map((li) => li.textContent)).toEqual(['1 cup lentils', '2 carrots']);
    expect(steps.map((li) => li.textContent)).toEqual(['Boil.', 'Serve.']);
  });
});
