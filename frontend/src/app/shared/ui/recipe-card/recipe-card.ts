import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { UI_TEXT } from '../../../core/i18n/ui-text';
import type { RecipeCardDto } from '@planty-chef/contracts';

/** Scheda ricetta: dati dal database, mai dal testo dell'LLM. Dumb. */
@Component({
  selector: 'pc-recipe-card',
  templateUrl: './recipe-card.html',
  styleUrl: './recipe-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RecipeCard {
  readonly recipe = input.required<RecipeCardDto>();

  protected readonly text = UI_TEXT.recipe;

  protected readonly meta = computed(() => {
    const { readyInMinutes, servings } = this.recipe();
    const parts: (string | null)[] = [
      readyInMinutes === null ? null : `${readyInMinutes} ${this.text.minutes}`,
      servings === null ? null : `${servings} ${this.text.servings}`,
    ];
    return parts.filter((part): part is string => part !== null).join(' · ');
  });

  protected readonly tags = computed(() => {
    const { vegan, glutenFree, dairyFree } = this.recipe();
    const tags: (string | null)[] = [
      vegan ? this.text.vegan : this.text.vegetarian,
      glutenFree ? this.text.glutenFree : null,
      dairyFree ? this.text.dairyFree : null,
    ];
    return tags.filter((tag): tag is string => tag !== null);
  });
}
