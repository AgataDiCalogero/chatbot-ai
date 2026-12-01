/** Ricetta normalizzata dal mapper: pronta per frase caratteristica ed embedding. */
export interface NormalizedRecipe {
  id: number;
  title: string;
  summary: string;
  sourceUrl: string | null;
  imageUrl: string | null;
  readyInMinutes: number | null;
  servings: number | null;
  vegan: boolean;
  vegetarian: boolean;
  glutenFree: boolean;
  dairyFree: boolean;
  dishTypes: string[];
  cuisines: string[];
  /** Diete dichiarate da Spoonacular (es. "lacto ovo vegetarian"), salvate come tag. */
  tags: string[];
  ingredients: string[];
  instructions: string[];
}
