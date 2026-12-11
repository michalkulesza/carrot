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
  DETAIL_COLUMNS,
  DETAIL_BLOCK_WIDTH_PX,
  FULL_LIST_MIN_WIDTH_PX,
  FULL_LIST_MIN_WIDTH_CLASS,
  getDetailBlockClass,
  joinSubtitle,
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

test('detail block collapses to zero width in the compact list and animates only its width', () => {
  const compact = getDetailBlockClass(true)
  const full = getDetailBlockClass(false)
  assert.ok(compact.includes('max-w-0'))
  assert.ok(full.includes(`max-w-[${DETAIL_BLOCK_WIDTH_PX}px]`))
  assert.equal(DETAIL_COLUMNS.split(' ').length, 5)
  assert.ok(FULL_LIST_MIN_WIDTH_PX > DETAIL_BLOCK_WIDTH_PX)
  assert.equal(FULL_LIST_MIN_WIDTH_CLASS, `min-w-[${FULL_LIST_MIN_WIDTH_PX}px]`)
})

test('joinSubtitle skips empty parts', () => {
  assert.equal(
    joinSubtitle(['35 min', null, false, '520 kcal', 'Dinner']),
    '35 min · 520 kcal · Dinner'
  )
  assert.equal(joinSubtitle([null, undefined]), '')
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
