const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { loadTs } = require('./loadTs.cjs')

const view = loadTs(
  path.join(
    __dirname,
    '../src/pages/MealPlanPage/SidePanel/Insights/insightsView.ts'
  )
)

test('parseStrip maps chars and tolerates null / unknown', () => {
  assert.equal(view.parseStrip(null), null)
  assert.equal(view.parseStrip(''), null)
  assert.deepEqual(view.parseStrip('rqnx'), ['r', 'q', 'n', 'n'])
})

test('toBarItems labels slugs and keeps API order and counts', () => {
  const items = view.toBarItems(
    [
      { slug: 'chicken', count: 9 },
      { slug: 'fish', count: 1 },
    ],
    (slug) => slug.toUpperCase()
  )
  assert.deepEqual(items, [
    { key: 'chicken', label: 'CHICKEN', count: 9 },
    { key: 'fish', label: 'FISH', count: 1 },
  ])
  assert.deepEqual(view.toBarItems([], (s) => s), [])
})

test('resolveTipValues translates only slug-valued keys', () => {
  const label = (group, slug) => `${group}:${slug}`
  assert.deepEqual(
    view.resolveTipValues(
      { protein: 'fish', carb: 'pasta', otherCarb: 'potatoes', otherCount: 4, count: 1 },
      label
    ),
    {
      protein: 'protein:fish',
      carb: 'carb:pasta',
      otherCarb: 'carb:potatoes',
      otherCount: 4,
      count: 1,
    }
  )
})
