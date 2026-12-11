const assert = require('node:assert/strict')
const path = require('node:path')
const { test } = require('node:test')
const { loadTs } = require('./loadTs.cjs')

const { buildPosition, placeVertically, anchoredStyle, isPointAnchor } = loadTs(
  path.resolve(__dirname, '../src/utils/anchoredPlacement.ts')
)

const viewport = { width: 1000, height: 800 }
const size = { width: 240, height: 200 }

test('buildPosition clamps into the viewport margin and names the origin', () => {
  assert.deepEqual(
    buildPosition(-50, 9999, size, viewport, 'right', 'bottom'),
    {
      left: 8,
      top: 592,
      origin: 'right bottom',
    }
  )
})

test('placeVertically opens below, flips above only when it fits', () => {
  const anchor = { left: 0, top: 100, right: 10, bottom: 130 }
  assert.deepEqual(placeVertically(anchor, 4, 200, 800), {
    top: 134,
    openUp: false,
  })
  const low = { left: 0, top: 700, right: 10, bottom: 730 }
  assert.deepEqual(placeVertically(low, 4, 200, 800), {
    top: 496,
    openUp: true,
  })
  const cramped = { left: 0, top: 50, right: 10, bottom: 780 }
  assert.deepEqual(placeVertically(cramped, 4, 200, 800), {
    top: 784,
    openUp: false,
  })
})

test('anchoredStyle defaults to the origin before a position exists', () => {
  assert.deepEqual(anchoredStyle(null), {
    left: 0,
    top: 0,
    transformOrigin: undefined,
  })
  assert.equal(isPointAnchor({ left: 1, top: 2, right: 1, bottom: 2 }), true)
})
