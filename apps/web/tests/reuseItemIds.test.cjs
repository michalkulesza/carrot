const assert = require('node:assert/strict')
const path = require('node:path')
const { test } = require('node:test')
const { loadTs } = require('./loadTs.cjs')

const { reuseItemIds } = loadTs(
  path.resolve(__dirname, '../src/utils/reuseItemIds.ts')
)
const item = (id, text, category = 'other') => ({ id, text, category })
const ids = (items) => items.map(({ id }) => id)

test('a retry keeps the ids of the failed attempt when the selection changed', () => {
  const previous = [item('a', 'onion'), item('b', 'milk'), item('c', 'salt')]
  const retry = [item('x', 'salt'), item('y', 'onion'), item('z', 'egg')]

  assert.deepEqual(ids(reuseItemIds(retry, previous)), ['c', 'a', 'z'])
})

test('identical lines never share an id', () => {
  const previous = [item('a', 'onion'), item('b', 'onion')]
  const retry = [item('x', 'onion'), item('y', 'onion'), item('z', 'onion')]

  assert.deepEqual(ids(reuseItemIds(retry, previous)), ['a', 'b', 'z'])
})
