const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const path = require('node:path')
const { test } = require('node:test')
const ts = require('typescript')

const file = path.resolve(
  __dirname,
  '../src/components/RecipesTable/helpers.ts'
)
const module_ = { exports: {} }
const source = ts.transpileModule(readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText
new Function('exports', 'module', source)(module_.exports, module_)
const {
  formatMacroValue,
  splitVisibleTags,
  getTableColumns,
  getTableMinWidth,
  getMacroShares,
  getColumnSortDirection,
  COLUMN_SORT_KEYS,
} = module_.exports

test('formatMacroValue rounds and dashes missing values', () => {
  assert.equal(formatMacroValue(null), '—')
  assert.equal(formatMacroValue(31.6), '32')
  assert.equal(formatMacroValue(0), '0')
})

test('splitVisibleTags caps the list and counts the rest', () => {
  assert.deepEqual(splitVisibleTags(['a', 'b'], 3), {
    visible: ['a', 'b'],
    hiddenCount: 0,
  })
  assert.deepEqual(splitVisibleTags(['a', 'b', 'c', 'd', 'e'], 3), {
    visible: ['a', 'b', 'c'],
    hiddenCount: 2,
  })
})

test('compact layout has fewer, narrower columns', () => {
  assert.ok(getTableColumns(true).split(' ').length < getTableColumns(false).split(' ').length)
  assert.ok(getTableMinWidth(true) < getTableMinWidth(false))
})

test('getMacroShares splits energy by macro (4 / 9 / 4 kcal per gram)', () => {
  assert.deepEqual(getMacroShares(22, 24, 28), {
    protein: 21.2,
    fat: 51.9,
    carbs: 26.9,
  })
})

test('getMacroShares treats missing macros as zero and returns null without any', () => {
  assert.deepEqual(getMacroShares(10, null, null), {
    protein: 100,
    fat: 0,
    carbs: 0,
  })
  assert.equal(getMacroShares(null, null, null), null)
  assert.equal(getMacroShares(0, 0, 0), null)
})

test('column headers map to the shared sort keys', () => {
  assert.deepEqual(COLUMN_SORT_KEYS, {
    recipe: 'name',
    time: 'time',
    kcal: 'kcal',
  })
})

test('getColumnSortDirection only reports the active column', () => {
  assert.equal(getColumnSortDirection('time', 'time', 'desc'), 'desc')
  assert.equal(getColumnSortDirection('recipe', 'name', 'asc'), 'asc')
  assert.equal(getColumnSortDirection('kcal', 'time', 'asc'), null)
  assert.equal(getColumnSortDirection('recipe', 'recent', 'desc'), null)
})
