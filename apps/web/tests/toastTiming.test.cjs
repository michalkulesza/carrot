const assert = require('node:assert/strict')
const path = require('node:path')
const { test } = require('node:test')
const { loadTs } = require('./loadTs.cjs')

const { clampToastTimeout, MIN_TOAST_MS, MIN_ACTION_TOAST_MS } = loadTs(
  path.resolve(__dirname, '../src/lib/clampToastTimeout.ts')
)

test('short toasts are raised to 6s, action toasts to 10s', () => {
  assert.equal(clampToastTimeout(3000, false), MIN_TOAST_MS)
  assert.equal(clampToastTimeout(4000, false), 6000)
  assert.equal(clampToastTimeout(undefined, false), 6000)
  assert.equal(clampToastTimeout(6000, true), MIN_ACTION_TOAST_MS)
  assert.equal(clampToastTimeout(undefined, true), 10000)
})

test('longer timeouts and persistent toasts are left alone', () => {
  assert.equal(clampToastTimeout(8000, false), 8000)
  assert.equal(clampToastTimeout(15000, true), 15000)
  assert.equal(clampToastTimeout(0, false), 0)
  assert.equal(clampToastTimeout(0, true), 0)
})
