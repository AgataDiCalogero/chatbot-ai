export type Diet = 'vegan' | 'vegetarian';

export type Intolerance = 'gluten' | 'dairy';

/** Sottoinsieme curato dei dishTypes Spoonacular, usato come filtro dal tool di ricerca. */
export type DishType =
  | 'main course'
  | 'side dish'
  | 'dessert'
  | 'appetizer'
  | 'salad'
  | 'breakfast'
  | 'soup'
  | 'snack'
  | 'beverage';

/** Ingredienti e procedimento: presenti solo dopo una chiamata a getRecipeDetails. */
export interface RecipeDetailsDto {
  ingredients: string[];
  instructions: string[];
}

/** Scheda ricetta mostrata in UI. Proviene sempre dal database, mai dal testo generato dall'LLM. */
export interface RecipeCardDto {
  id: number;
  title: string;
  summary: string;
  imageUrl: string | null;
  sourceUrl: string | null;
  readyInMinutes: number | null;
  servings: number | null;
  vegan: boolean;
  glutenFree: boolean;
  dairyFree: boolean;
  details: RecipeDetailsDto | null;
}

/** Criteri con cui l'LLM ha invocato searchRecipes (query sempre in inglese, come il dataset). */
export interface RecipeSearchCriteria {
  query: string;
  diet: Diet | null;
  intolerances: Intolerance[];
  dishType: DishType | null;
  maxReadyTime: number | null;
  excludeIngredients: string[];
}
