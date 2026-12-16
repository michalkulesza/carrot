const assert = require('node:assert/strict')
const path = require('node:path')
const { test } = require('node:test')
const { loadTs } = require('./loadTs.cjs')

const { createFocusLayerStack, tabWrapTarget } = loadTs(
  path.resolve(__dirname, '../src/utils/focusLayers.ts')
)

test('only the most recently opened layer is on top', () => {
  const stack = createFocusLayerStack()
  const dialog = stack.push(true)
  const menu = stack.push(false)
  assert.equal(stack.isTop(menu), true)
  assert.equal(stack.isTop(dialog), false)
  assert.equal(stack.size(), 2)
})

test('closing the top layer hands Escape back to the one beneath', () => {
  const stack = createFocusLayerStack()
  const dialog = stack.push(true)
  const menu = stack.push(false)
  stack.remove(menu)
  assert.equal(stack.isTop(dialog), true)
  stack.remove(dialog)
  assert.equal(stack.top(), undefined)
})

test('layers may close out of order and twice without corrupting the stack', () => {
  const stack = createFocusLayerStack()
  const first = stack.push(true)
  const second = stack.push(true)
  const third = stack.push(false)
  stack.remove(second)
  stack.remove(second)
  assert.equal(stack.isTop(third), true)
  stack.remove(third)
  assert.equal(stack.isTop(first), true)
  assert.equal(stack.size(), 1)
})

test('a layer that was removed is never on top again, even after a new push', () => {
  const stack = createFocusLayerStack()
  const old = stack.push(true)
  stack.remove(old)
  const fresh = stack.push(true)
  assert.equal(stack.isTop(old), false)
  assert.equal(stack.isTop(fresh), true)
  assert.notEqual(old.id, fresh.id)
})

test('Tab wraps at the ends of a trapped layer and is left alone elsewhere', () => {
  assert.equal(tabWrapTarget(2, 3, false), 0)
  assert.equal(tabWrapTarget(0, 3, true), 2)
  assert.equal(tabWrapTarget(1, 3, false), null)
  assert.equal(tabWrapTarget(1, 3, true), null)
  // Focus on the container itself (not in the tabbable list): go to the first or last.
  assert.equal(tabWrapTarget(-1, 3, false), 0)
  assert.equal(tabWrapTarget(-1, 3, true), 2)
  assert.equal(tabWrapTarget(0, 1, false), 0)
  assert.equal(tabWrapTarget(0, 0, false), null)
})
