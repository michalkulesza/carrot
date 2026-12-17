import type { AllergenFlag, IngredientConversion, IngredientConversionField, SaveComponent } from "../types";

const fields = [
  "shopping_list_ingredients",
  "metric_ingredients",
  "imperial_ingredients",
] as const;

const conversionFields: IngredientConversionField[] = [
  "metric_ingredient_conversions",
  "imperial_ingredient_conversions",
];

interface SubstitutionComponent {
  ingredient_flags?: (AllergenFlag | null)[] | null;
  shopping_list_ingredients?: string[] | null;
  metric_ingredients?: string[] | null;
  imperial_ingredients?: string[] | null;
  metric_ingredient_conversions?: (IngredientConversion | null)[] | null;
  imperial_ingredient_conversions?: (IngredientConversion | null)[] | null;
}

// The caller supplies serialized ingredients so this also works with editable forms.
export function substituteIngredient<T extends SubstitutionComponent>(
  component: T,
  ingredients: string[],
  index: number,
  apply: boolean,
  substitute?: string,
): T {
  const flag = component.ingredient_flags?.[index];
  const display = apply ? (substitute ?? flag?.substitute) : flag?.original_display;
  if (!flag || !display || (apply && flag.substitute_applied)) return component;
  const result = { ...component };
  const originals: Record<string, string> = {};
  for (const field of fields) {
    const values = ingredients.map(
      (ingredient, i) => component[field]?.[i] ?? ingredient,
    );
    originals[field] = values[index] ?? display;
    values[index] = apply
      ? display
      : (flag.original_values?.[field] ?? display);
    result[field] = values;
  }
  // Substitute text carries its own measure, so its conversion entry is parked on the flag until undo.
  const originalConversions: Partial<Record<IngredientConversionField, IngredientConversion | null>> = {};
  for (const field of conversionFields) {
    const entries = component[field];
    if (!entries || index >= entries.length) continue;
    originalConversions[field] = entries[index];
    const restoredEntry = flag.original_conversions?.[field] ?? null;
    result[field] = entries.map((entry, i) => (i === index ? (apply ? null : restoredEntry) : entry));
  }
  result.ingredient_flags = (component.ingredient_flags ?? []).map(
    (value, i) =>
      i === index
        ? {
            ...flag,
            substitute: apply ? display : flag.substitute,
            substitute_applied: apply,
            original_display: apply ? (ingredients[index] ?? null) : null,
            original_values: apply ? originals : null,
            original_conversions: apply ? originalConversions : null,
          }
        : value,
  );
  return result;
}

export interface SubstitutionTarget {
  ci: number;
  ii: number;
  substitute?: string;
}

export const applyIngredientReplace = (
  components: SaveComponent[],
  ci: number,
  ii: number,
  substitute?: string,
): SaveComponent[] | null => {
  const flag = components[ci]?.ingredient_flags?.[ii];
  const replacement = substitute ?? flag?.substitute;
  if (!flag || !replacement || flag.substitute_applied) return null;

  return components.map((component, index) =>
    index !== ci
      ? component
      : {
          ...substituteIngredient(component, component.ingredients, ii, true, replacement),
          ingredients: component.ingredients.map((value, valueIndex) =>
            valueIndex === ii ? replacement : value,
          ),
        },
  );
};

export const applyIngredientRestore = (
  components: SaveComponent[],
  ci: number,
  ii: number,
): SaveComponent[] | null => {
  const flag = components[ci]?.ingredient_flags?.[ii];
  if (!flag?.original_display) return null;

  return components.map((component, index) =>
    index !== ci
      ? component
      : {
          ...substituteIngredient(component, component.ingredients, ii, false),
          ingredients: component.ingredients.map((value, valueIndex) =>
            valueIndex === ii ? flag.original_display! : value,
          ),
        },
  );
};

const applyMany = (
  components: SaveComponent[],
  targets: SubstitutionTarget[],
  applyOne: (
    components: SaveComponent[],
    ci: number,
    ii: number,
    substitute?: string,
  ) => SaveComponent[] | null,
): SaveComponent[] | null => {
  let result = components;
  let changed = false;
  for (const { ci, ii, substitute } of targets) {
    const next = applyOne(result, ci, ii, substitute);
    if (!next) continue;
    result = next;
    changed = true;
  }

  return changed ? result : null;
};

export const applyIngredientReplaceMany = (
  components: SaveComponent[],
  targets: SubstitutionTarget[],
) => applyMany(components, targets, applyIngredientReplace);

export const applyIngredientRestoreMany = (
  components: SaveComponent[],
  targets: SubstitutionTarget[],
) => applyMany(components, targets, applyIngredientRestore);
