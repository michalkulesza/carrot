const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const path = require('node:path')
const { test } = require('node:test')
const ts = require('typescript')

const load = (relative) => {
  const file = path.resolve(__dirname, relative)
  const module_ = { exports: {} }
  const source = ts.transpileModule(readFileSync(file, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
    },
  }).outputText
  const localRequire = (request) =>
    load(path.join(path.dirname(file), request + '.ts'))
  new Function('exports', 'module', 'require', source)(
    module_.exports,
    module_,
    localRequire
  )

  return module_.exports
}

const matching = load('../src/components/AddToListPopover/listMatching.ts')
const placement = load('../src/components/AddToListPopover/placement.ts')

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
