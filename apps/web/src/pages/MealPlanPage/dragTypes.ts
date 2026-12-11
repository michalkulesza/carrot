/** Set by dish chips: the id of the plan entry being moved. */
export const ENTRY_DRAG_TYPE = 'application/x-carrot-entry-id'
/** Set by the side panel's picker rows: the id of the recipe to add. */
export const RECIPE_DRAG_TYPE = 'application/x-carrot-recipe-id'

export const isPlanDrag = (types: readonly string[]): boolean =>
  types.includes(ENTRY_DRAG_TYPE) || types.includes(RECIPE_DRAG_TYPE)
