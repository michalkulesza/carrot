const assert = require('node:assert/strict')
const path = require('node:path')
const { test } = require('node:test')
const { loadTs } = require('./loadTs.cjs')

// `ShoppingListPage/itemQuantity.ts` re-exports `@carrot/shared/utils/itemQuantity`, a package
// specifier that loadTs cannot resolve on its own, so hand it the source file as an alias.
const aliases = {
  '@carrot/shared/utils/itemQuantity': loadTs(
    path.resolve(
      __dirname,
      '../../../packages/shared/src/utils/itemQuantity.ts'
    )
  ),
}
const load = (relative) => loadTs(path.resolve(__dirname, relative), aliases)

const matching = load('../src/components/AddToListPopover/listMatching.ts')
const placement = load('../src/components/AddToListPopover/placement.ts')

const helpers = loadTs(
  path.resolve(__dirname, '../src/components/AddToListPopover/helpers.ts'),
  // Only used to build rows; the real module pulls in the browser API client.
  { ...aliases, '../RecipeDetailModal/helpers': {} }
)

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

test('toInputs gives every ticked line its own UUID, which the API requires', () => {
  const row = (key, text, inList = null) => ({
    key,
    amount: '',
    name: text,
    text,
    category: 'other',
    inList,
  })
  const rows = [row('0-0', 'onion'), row('0-1', 'milk'), row('0-2', 'salt', '')]
  const inputs = helpers.toInputs(rows, new Map())

  assert.deepEqual(
    inputs.map((input) => input.text),
    ['onion', 'milk']
  )
  inputs.forEach((input) => assert.match(input.id, UUID_PATTERN))
  assert.equal(new Set(inputs.map((input) => input.id)).size, inputs.length)
})

const item = (text, completed = false) => ({ text, completed })

test('normalizeName ignores case, accents and spacing', () => {
  assert.equal(matching.normalizeName('  Crème  Fraîche '), 'creme fraiche')
})

test('findListedAmount returns the existing quantity of an unticked match', () => {
  const items = [item('1 carton double cream'), item('2 kg flour', true)]
  assert.equal(matching.findListedAmount('Double Cream', items), '1 carton')
  assert.equal(matching.findListedAmount('flour', items), null)
  assert.equal(matching.findListedAmount('garlic', items), null)
  assert.equal(matching.findListedAmount('milk', [item('milk')]), '')
})

const viewport = { width: 1000, height: 800 }
const size = { width: 400, height: 500 }

test('placePopover opens below, left aligned', () => {
  const pos = placement.placePopover(
    { left: 100, top: 100, right: 300, bottom: 140 },
    size,
    viewport
  )
  assert.deepEqual([pos.left, pos.top, pos.origin], [100, 148, 'left top'])
})

test('placePopover flips above and to the right edge near the corner', () => {
  const pos = placement.placePopover(
    { left: 900, top: 700, right: 980, bottom: 740 },
    size,
    viewport
  )
  assert.equal(pos.origin, 'right bottom')
  assert.equal(pos.left, 580)
  assert.equal(pos.top, 192)
})

test('placePopover clamps when neither side fits', () => {
  const pos = placement.placePopover(
    { left: 0, top: 100, right: 40, bottom: 140 },
    { width: 400, height: 780 },
    viewport
  )
  assert.equal(pos.top, 12)
})

test('placePopover overlay puts its top-left corner on the anchor', () => {
  const pos = placement.placePopover(
    { left: 200, top: 300, right: 440, bottom: 340 },
    { width: 400, height: 300 },
    { width: 1200, height: 900 },
    'overlay'
  )
  assert.equal(pos.left, 200)
  assert.equal(pos.top, 300)
})

test('placePopover overlay stays on screen near the corner', () => {
  const pos = placement.placePopover(
    { left: 1100, top: 800, right: 1190, bottom: 840 },
    { width: 400, height: 300 },
    { width: 1200, height: 900 },
    'overlay'
  )
  assert.equal(pos.left, 1200 - 400 - 8)
  assert.equal(pos.top, 900 - 300 - 8)
})
