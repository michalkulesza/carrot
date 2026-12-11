const assert = require('node:assert/strict')
const path = require('node:path')
const { test } = require('node:test')
const { loadTs } = require('./loadTs.cjs')

const load = (relative) => loadTs(path.resolve(__dirname, relative))

const selection = load('../src/pages/RecipesPage/selectionHelpers.ts')
const actions = load('../src/pages/RecipesPage/RecipeActions/helpers.ts')
const bulkBar = load('../src/pages/RecipesPage/BulkBar/helpers.ts')
const preview = load('../src/pages/RecipesPage/RecipePreview/helpers.ts')

test('toggleId adds and removes without mutating', () => {
  const start = new Set(['a'])
  const added = selection.toggleId(start, 'b')
  assert.deepEqual([...added].sort(), ['a', 'b'])
  assert.deepEqual([...start], ['a'])
  assert.deepEqual([...selection.toggleId(added, 'a')], ['b'])
})

test('pruneSelection drops ids that left the list and keeps identity when unchanged', () => {
  const current = new Set(['a', 'b'])
  assert.equal(selection.pruneSelection(current, ['a', 'b', 'c']), current)
  assert.deepEqual([...selection.pruneSelection(current, ['b'])], ['b'])
})

test('household helpers', () => {
  const households = [{ id: 'h1' }, { id: 'h2' }, { id: 'h3' }]
  assert.deepEqual(
    actions.getOtherHouseholds(households, 'h1').map((h) => h.id),
    ['h2', 'h3']
  )
  assert.deepEqual(
    actions.getMoveTargets(households, 'h2').map((h) => h.id),
    ['h1', 'h3']
  )
  assert.deepEqual(actions.getMoveTargets(households, null), [])
  assert.deepEqual(actions.getMoveTargets([{ id: 'h1' }], 'h1'), [])
})

test('countRecipesWithPlannedDays counts recipes with at least one planned day', () => {
  assert.equal(
    actions.countRecipesWithPlannedDays(['a', 'b', 'c'], { a: 2, c: 0 }),
    1
  )
  assert.equal(actions.buildCopyTitle('Soup', '(copy)'), 'Soup (copy)')
})

test('Escape clears the selection only when nothing else takes the key first', () => {
  const docWith = (...els) => ({ querySelectorAll: () => els })
  const visible = { closest: () => null }
  const hiddenWrapper = { closest: () => ({}) }
  const none = docWith()
  const open = docWith(visible)
  const esc = { key: 'Escape', defaultPrevented: false }
  assert.equal(bulkBar.shouldClearOnEscape(esc, none, false), true)
  assert.equal(bulkBar.shouldClearOnEscape(esc, open, false), false)
  // closed-but-mounted dialog (hidden / aria-hidden / inert) does not block
  assert.equal(
    bulkBar.shouldClearOnEscape(esc, docWith(hiddenWrapper), false),
    true
  )
  assert.equal(bulkBar.shouldClearOnEscape(esc, none, true), false)
  assert.equal(
    bulkBar.shouldClearOnEscape(
      { ...esc, defaultPrevented: true },
      none,
      false
    ),
    false
  )
  assert.equal(
    bulkBar.shouldClearOnEscape({ ...esc, key: 'a' }, none, false),
    false
  )
})

test('Escape closes the preview unless a layer is open, blocked or handled', () => {
  const none = { querySelector: () => null }
  const open = { querySelector: () => ({}) }
  const esc = { key: 'Escape', defaultPrevented: false }
  assert.equal(preview.shouldClosePreviewOnEscape(esc, none, false), true)
  assert.equal(preview.shouldClosePreviewOnEscape(esc, open, false), false)
  assert.equal(preview.shouldClosePreviewOnEscape(esc, none, true), false)
  assert.equal(
    preview.shouldClosePreviewOnEscape(
      { ...esc, defaultPrevented: true },
      none,
      false
    ),
    false
  )
})

test('getBulkServingScale uses the saved servings preference, else scale 1', () => {
  const recipe = { id: 'r', servings: 4 }
  assert.equal(actions.getBulkServingScale(recipe, undefined), 1)
  assert.equal(actions.getBulkServingScale(recipe, { other: 8 }), 1)
  assert.equal(actions.getBulkServingScale(recipe, { r: 8 }), 2)
  assert.equal(actions.getBulkServingScale(recipe, { r: 2 }), 0.5)
  assert.equal(
    actions.getBulkServingScale({ id: 'r', servings: null }, { r: 8 }),
    1
  )
})

const duplicateDialog = load(
  '../src/pages/RecipesPage/DuplicateRecipeDialog/helpers.ts'
)

test('placeDuplicateDialog overlaps the row, right-aligned, and flips near the bottom', () => {
  const size = { width: 380, height: 300 }
  const viewport = { width: 1440, height: 960 }
  const row = { left: 276, right: 1404, top: 377, bottom: 445 }
  const below = duplicateDialog.placeDuplicateDialog(row, size, viewport)
  assert.equal(below.top, 392)
  assert.equal(below.left, 1404 - 14 - 380)
  assert.equal(below.origin, 'right top')

  const low = { left: 276, right: 1404, top: 880, bottom: 948 }
  const flipped = duplicateDialog.placeDuplicateDialog(low, size, viewport)
  assert.equal(flipped.origin, 'right bottom')
  assert.ok(flipped.top + 300 <= 960 - 8)

  const narrow = duplicateDialog.placeDuplicateDialog(
    { left: 0, right: 100, top: 10, bottom: 50 },
    size,
    { width: 400, height: 960 }
  )
  assert.equal(narrow.left, 8)
})

test('canSubmitDuplicate needs a name and no request in flight', () => {
  assert.equal(duplicateDialog.canSubmitDuplicate('Soup (copy)', false), true)
  assert.equal(duplicateDialog.canSubmitDuplicate('   ', false), false)
  assert.equal(duplicateDialog.canSubmitDuplicate('Soup', true), false)
})
