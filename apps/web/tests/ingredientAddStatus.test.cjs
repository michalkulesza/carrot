const assert = require('node:assert/strict')
const path = require('node:path')
const { test } = require('node:test')
const { loadTs } = require('./loadTs.cjs')

const { unclaimedKeys, withStatus, withoutKeys } = loadTs(
  path.resolve(
    __dirname,
    '../src/components/RecipeDetailModal/ingredientAddStatus.ts'
  )
)

test('a rapid second claim of the same keys returns nothing', () => {
  const first = unclaimedKeys(new Map(), ['0-0', '0-1'])
  const claimed = withStatus(new Map(), first, 'pending')

  assert.deepEqual(first, ['0-0', '0-1'])
  assert.deepEqual(unclaimedKeys(claimed, ['0-0', '0-1']), [])
})

test('a failed request frees its keys to be claimed again', () => {
  const pending = withStatus(new Map(), ['0-0'], 'pending')
  const failed = withoutKeys(pending, ['0-0'])

  assert.deepEqual(unclaimedKeys(failed, ['0-0']), ['0-0'])
})

test('other keys are untouched and inputs are never mutated', () => {
  const start = new Map([['0-0', 'added']])
  const pending = withStatus(start, ['0-1'], 'pending')
  const removed = withoutKeys(pending, ['0-1'])

  assert.deepEqual([...start], [['0-0', 'added']])
  assert.equal(pending.get('0-0'), 'added')
  assert.equal(pending.get('0-1'), 'pending')
  assert.deepEqual([...removed], [['0-0', 'added']])
  assert.deepEqual(unclaimedKeys(pending, ['0-0', '0-1', '0-2']), ['0-2'])
})
