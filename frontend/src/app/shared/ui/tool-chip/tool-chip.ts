import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { UI_TEXT } from '../../../core/i18n/ui-text';
import type { ToolActivity } from '@planty-chef/contracts';

const FILTER_LABELS = {
  vegan: UI_TEXT.recipe.vegan,
  vegetarian: UI_TEXT.recipe.vegetarian,
  gluten: UI_TEXT.recipe.glutenFree,
  dairy: UI_TEXT.recipe.dairyFree,
} as const;

/** Chip "sto cercando": riassume i criteri del tool in corso. Dumb. */
@Component({
  selector: 'pc-tool-chip',
  templateUrl: './tool-chip.html',
  styleUrl: './tool-chip.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ToolChip {
  readonly activity = input.required<ToolActivity>();

  protected readonly label = computed(() => {
    const activity = this.activity();
    if (activity.tool === 'getRecipeDetails') {
      return UI_TEXT.chat.loadingDetails;
    }
    const { diet, intolerances, maxReadyTime } = activity.criteria;
    const parts = [
      diet ? FILTER_LABELS[diet] : null,
      ...intolerances.map((item) => FILTER_LABELS[item]),
      maxReadyTime ? `entro ${maxReadyTime} ${UI_TEXT.recipe.minutes}` : null,
    ].filter((part): part is string => part !== null);
    return parts.length > 0
      ? `${UI_TEXT.chat.searching}: ${parts.join(' · ')}`
      : UI_TEXT.chat.searching;
  });
}
