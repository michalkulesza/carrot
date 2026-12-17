const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const path = require('node:path')
const { test } = require('node:test')
const ts = require('typescript')

const file = path.resolve(
  __dirname,
  '../../../packages/shared/src/taxonomy/sort.ts'
)
// Minimal loader: transpiles the TypeScript module and any relative TypeScript imports it has.
const loadTs = (file) => {
  const module_ = { exports: {} }
  const source = ts.transpileModule(readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText
  const localRequire = (request) =>
    request.startsWith('.')
      ? loadTs(path.resolve(path.dirname(file), `${request}.ts`))
      : require(request)
  new Function('exports', 'module', 'require', source)(
    module_.exports,
    module_,
    localRequire
  )

  return module_.exports
}
const module_ = { exports: loadTs(file) }
const { sortRecipes, defaultDirection, isDefaultSort, analyticsSortName } =
  module_.exports

const recipe = (id, title, day, time = null, kcal = null) => ({
  id,
  title,
  created_at: `2026-01-${day}T10:00:00Z`,
  total_time_minutes: time,
  kcal_per_serving: kcal,
})

const recipes = [
  recipe('a', 'Banana bread', '01', 60, 300),
  recipe('b', 'apple pie', '03', null, 450),
  recipe('c', 'Carrot soup', '02', 20, null),
  recipe('d', 'Dal', '04', 20, 200),
]
const ids = (list) => list.map((r) => r.id).join('')

test('recent defaults to newest first and flips to oldest first', () => {
  assert.equal(ids(sortRecipes(recipes, 'recent', 'desc')), 'dbca')
  assert.equal(ids(sortRecipes(recipes, 'recent', 'asc')), 'acbd')
})

test('name sorts case-insensitively in both directions', () => {
  assert.equal(ids(sortRecipes(recipes, 'name', 'asc')), 'bacd')
  assert.equal(ids(sortRecipes(recipes, 'name', 'desc')), 'dcab')
})

test('time puts missing values last and breaks ties by newest', () => {
  assert.equal(ids(sortRecipes(recipes, 'time', 'asc')), 'dcab')
  assert.equal(ids(sortRecipes(recipes, 'time', 'desc')), 'adcb')
})

test('kcal puts missing values last in both directions', () => {
  assert.equal(ids(sortRecipes(recipes, 'kcal', 'asc')), 'dabc')
  assert.equal(ids(sortRecipes(recipes, 'kcal', 'desc')), 'badc')
})

test('most cooked falls back to recently added on ties', () => {
  const counts = { a: 3, c: 3 }
  assert.equal(ids(sortRecipes(recipes, 'mostCooked', 'desc', counts)), 'cadb')
  assert.equal(ids(sortRecipes(recipes, 'mostCooked', 'desc')), 'dbca')
})

test('does not mutate its input', () => {
  const copy = recipes.slice()
  sortRecipes(recipes, 'name', 'asc')
  assert.deepEqual(recipes, copy)
})

test('default sort helpers', () => {
  assert.equal(defaultDirection('name'), 'asc')
  assert.equal(defaultDirection('mostCooked'), 'desc')
  assert.equal(isDefaultSort('recent', 'desc'), true)
  assert.equal(isDefaultSort('recent', 'asc'), false)
  assert.equal(isDefaultSort('name', 'asc'), false)
  assert.equal(analyticsSortName('mostCooked'), 'most_cooked')
})
