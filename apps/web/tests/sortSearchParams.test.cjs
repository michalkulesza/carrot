const assert = require('node:assert/strict')
const path = require('node:path')
const { test } = require('node:test')
const { loadTs } = require('./loadTs.cjs')

const taxonomy = loadTs(
  path.resolve(__dirname, '../../../packages/shared/src/taxonomy/index.ts')
)
const { parseSort, applySort } = loadTs(
  path.resolve(__dirname, '../src/pages/RecipesPage/sortSearchParams.ts'),
  { '@carrot/shared/taxonomy': taxonomy }
)

test('parseSort falls back to the default sort for unknown values', () => {
  const parsed = parseSort(new URLSearchParams('sort=bogus&dir=sideways'))
  assert.equal(parsed.sort, taxonomy.DEFAULT_SORT)
  assert.equal(
    parsed.direction,
    taxonomy.defaultDirection(taxonomy.DEFAULT_SORT)
  )
})

test('applySort omits the default sort and direction, and keeps other params', () => {
  const params = new URLSearchParams('q=soup&sort=time&dir=desc')
  applySort(
    params,
    taxonomy.DEFAULT_SORT,
    taxonomy.defaultDirection(taxonomy.DEFAULT_SORT)
  )
  assert.equal(params.toString(), 'q=soup')
})

test('applySort and parseSort round-trip a non-default sort', () => {
  const other = taxonomy.SORT_KEYS.find((key) => key !== taxonomy.DEFAULT_SORT)
  const direction = taxonomy.defaultDirection(other) === 'asc' ? 'desc' : 'asc'
  const params = new URLSearchParams()
  applySort(params, other, direction)
  assert.deepEqual(parseSort(params), { sort: other, direction })
})
