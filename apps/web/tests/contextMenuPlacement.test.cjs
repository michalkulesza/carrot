const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const path = require('node:path')
const { test } = require('node:test')
const ts = require('typescript')

const file = path.resolve(__dirname, '../src/components/ContextMenu/helpers.ts')
const module_ = { exports: {} }
const source = ts.transpileModule(readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText
new Function('exports', 'module', source)(module_.exports, module_)
const { placePanel, placeSubmenu, wrapIndex, pointAnchor } = module_.exports

const viewport = { width: 1000, height: 800 }
const size = { width: 240, height: 200 }

test('button anchor opens below, right edges aligned', () => {
  const pos = placePanel(
    { left: 900, top: 100, right: 930, bottom: 130 },
    size,
    viewport
  )
  assert.equal(pos.left, 690)
  assert.equal(pos.top, 134)
})

test('button anchor flips up near the bottom', () => {
  const pos = placePanel(
    { left: 900, top: 700, right: 930, bottom: 730 },
    size,
    viewport
  )
  assert.equal(pos.top, 700 - 4 - 200)
  assert.match(pos.origin, /bottom/)
})

test('cursor opens at the point and flips left / up near the edges', () => {
  assert.deepEqual(
    placePanel(pointAnchor(100, 100), size, viewport),
    { left: 100, top: 100, origin: 'left top' }
  )
  const flipped = placePanel(pointAnchor(900, 750), size, viewport)
  assert.equal(flipped.left, 660)
  assert.equal(flipped.top, 550)
  assert.equal(flipped.origin, 'right bottom')
})

test('menu stays inside the viewport margin', () => {
  const pos = placePanel(pointAnchor(2, 2), size, viewport)
  assert.ok(pos.left >= 8 && pos.top >= 8)
})

test('submenu cascades right with a 4px overlap, aligned to its row', () => {
  const pos = placeSubmenu(
    { left: 100, top: 100, right: 340, bottom: 300 },
    { left: 106, top: 150, right: 334, bottom: 186 },
    size,
    viewport
  )
  assert.equal(pos.left, 336)
  assert.equal(pos.top, 144)
})

test('submenu flips left near the right edge', () => {
  const pos = placeSubmenu(
    { left: 700, top: 100, right: 940, bottom: 300 },
    { left: 706, top: 150, right: 934, bottom: 186 },
    size,
    viewport
  )
  assert.equal(pos.left, 700 - 240 + 4)
  assert.match(pos.origin, /^right/)
})

test('wrapIndex wraps both ways', () => {
  assert.equal(wrapIndex(2, 1, 3), 0)
  assert.equal(wrapIndex(0, -1, 3), 2)
  assert.equal(wrapIndex(-1, 1, 3), 0)
  assert.equal(wrapIndex(0, 1, 0), -1)
})

const { stepChoice } = module_.exports
const anchor = { left: 20, top: 700, right: 60, bottom: 730 }

test('above-start opens above the anchor, left edges aligned', () => {
  const pos = placePanel(anchor, size, viewport, 'above-start')
  assert.equal(pos.left, 20)
  assert.equal(pos.top, 700 - 8 - 200)
  assert.match(pos.origin, /bottom/)
})

test('above-start falls back below when there is no room above', () => {
  const pos = placePanel(
    { left: 20, top: 50, right: 60, bottom: 80 },
    size,
    viewport,
    'above-start'
  )
  assert.equal(pos.top, 88)
})

test('below-start aligns left edges and clamps inside the viewport', () => {
  const pos = placePanel(
    { left: 900, top: 100, right: 940, bottom: 130 },
    size,
    viewport,
    'below-start'
  )
  assert.equal(pos.left, 1000 - 240 - 8)
  assert.equal(pos.top, 138)
})

test('right-start opens beside the anchor, top aligned', () => {
  const pos = placePanel(
    { left: 14, top: 40, right: 70, bottom: 88 },
    size,
    viewport,
    'right-start'
  )
  assert.deepEqual([pos.left, pos.top], [78, 40])
})

test('stepChoice stops at both ends', () => {
  assert.equal(stepChoice(0, -1, 3), 0)
  assert.equal(stepChoice(2, 1, 3), 2)
  assert.equal(stepChoice(1, 1, 3), 2)
})
