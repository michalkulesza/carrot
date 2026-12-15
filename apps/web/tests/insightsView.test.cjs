const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { loadTs } = require('./loadTs.cjs')

const dateUtils = loadTs(
  path.join(__dirname, '../../../packages/shared/src/utils/dateUtils.ts')
)
const view = loadTs(
  path.join(
    __dirname,
    '../src/pages/MealPlanPage/SidePanel/Insights/insightsView.ts'
  ),
  { '@carrot/shared/utils/dateUtils': dateUtils }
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

test('toStripDays ends on today and counts back one day per cell', () => {
  assert.equal(view.toStripDays(null, '2026-12-15'), null)
  assert.deepEqual(view.toStripDays('rqn', '2026-12-15'), [
    { kind: 'r', date: '2026-12-13' },
    { kind: 'q', date: '2026-12-14' },
    { kind: 'n', date: '2026-12-15' },
  ])
})

test('toStripDays crosses month and year boundaries', () => {
  const days = view.toStripDays('rrrrrrr', '2027-01-03')
  assert.equal(days[0].date, '2026-12-28')
  assert.equal(days[3].date, '2026-12-31')
  assert.equal(days[6].date, '2027-01-03')
})

test('toStripDays covers a 30 day window', () => {
  const days = view.toStripDays('n'.repeat(30), '2026-12-15')
  assert.equal(days.length, 30)
  assert.equal(days[0].date, '2026-11-16')
})

test('formatStripDate gives a short weekday, day and month', () => {
  assert.equal(view.formatStripDate('2026-12-08', 'en-US'), 'Tue, Dec 8')
})
