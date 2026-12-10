const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const path = require('node:path')
const { test } = require('node:test')
const ts = require('typescript')

const webRoot = path.resolve(__dirname, '..')
const sharedRoot = path.resolve(webRoot, '../../packages/shared/src')
const load = (filename) => {
  // These pure helpers only need the unit vocabulary from the browser API client.
  if (filename === path.join(webRoot, 'src/api/client.ts')) {
    return load(path.join(sharedRoot, 'types.ts'))
  }
  const module = { exports: {} }
  const source = ts.transpileModule(readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText
  const requireSource = (name) => {
    if (name.startsWith('@carrot/shared/')) {
      return load(path.join(sharedRoot, `${name.slice('@carrot/shared/'.length)}.ts`))
    }
    if (name.startsWith('.')) return load(path.resolve(path.dirname(filename), `${name}.ts`))
    return require(name)
  }
  new Function('require', 'exports', 'module', source)(requireSource, module.exports, module)
  return module.exports
}
const { serializeIngredient } = load(path.join(webRoot, 'src/components/RecipeDetailModal/helpers.ts'))
const { applyIngredientReplace, applyIngredientRestore } = load(path.join(sharedRoot, 'utils/ingredientSubstitution.ts'))

// Server-side auto-apply (services/api allergen_substitutes.apply_auto_substitutes) stores a saved
// component in this shape; the web client only restores and re-applies it.
test('restoring an auto-applied substitute brings back the original, and replace re-applies it', () => {
  const saved = {
    ingredients: [serializeIngredient({ qty: '60', unit: 'g', name: 'tahini' })],
    steps: [],
    shopping_list_ingredients: ['60 g tahini'],
    metric_ingredients: ['60 g tahini'],
    imperial_ingredients: ['60 g tahini'],
    ingredient_flags: [{
      allergen: 'peanuts',
      substitute: '60 g tahini',
      substitute_applied: true,
      original_display: '100 g peanut butter',
      original_values: {
        shopping_list_ingredients: '100 g peanut butter',
        metric_ingredients: '100 g peanut butter',
        imperial_ingredients: '3.5 oz peanut butter',
      },
    }],
  }
  const restored = applyIngredientRestore([saved], 0, 0)[0]
  assert.deepEqual(restored.ingredients, ['100 g peanut butter'])
  assert.deepEqual(restored.metric_ingredients, ['100 g peanut butter'])
  assert.deepEqual(restored.imperial_ingredients, ['3.5 oz peanut butter'])
  assert.deepEqual(restored.shopping_list_ingredients, ['100 g peanut butter'])
  assert.equal(restored.ingredient_flags[0].substitute_applied, false)
  const replaced = applyIngredientReplace([restored], 0, 0)[0]
  for (const field of ['ingredients', 'metric_ingredients', 'imperial_ingredients', 'shopping_list_ingredients']) {
    assert.deepEqual(replaced[field], ['60 g tahini'])
  }
  assert.equal(replaced.ingredient_flags[0].substitute_applied, true)
  assert.equal(replaced.ingredient_flags[0].original_display, '100 g peanut butter')
})
