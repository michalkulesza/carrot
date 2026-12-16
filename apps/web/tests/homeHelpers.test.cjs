const assert = require('node:assert/strict')
const path = require('node:path')
const { test } = require('node:test')
const { loadTs } = require('./loadTs.cjs')

const dateUtils = loadTs(
  path.resolve(__dirname, '../../../packages/shared/src/utils/dateUtils.ts')
)
const h = loadTs(path.resolve(__dirname, '../src/pages/HomePage/helpers.ts'), {
  '@carrot/shared/utils/dateUtils': dateUtils,
})

const recipe = (id, extra = {}) => ({ id, title: id, is_favourite: false, ...extra })
const dish = (id, date, extra = {}) => ({
  id: `e-${id}`,
  date,
  recipe: recipe(id),
  text: null,
  ...extra,
})

test('greetingPeriod switches at 5, 12 and 18', () => {
  assert.equal(h.greetingPeriod(4), 'evening')
  assert.equal(h.greetingPeriod(5), 'morning')
  assert.equal(h.greetingPeriod(11), 'morning')
  assert.equal(h.greetingPeriod(12), 'afternoon')
  assert.equal(h.greetingPeriod(17), 'afternoon')
  assert.equal(h.greetingPeriod(18), 'evening')
  assert.equal(h.greetingPeriod(0), 'evening')
})

test('greetingName uses the first word, or null without a name', () => {
  assert.equal(h.greetingName('  Ada  Lovelace '), 'Ada')
  assert.equal(h.greetingName(''), null)
  assert.equal(h.greetingName(null), null)
})

test('homeWeek follows the week start day', () => {
  // 2026-12-10 is a Thursday.
  const monday = h.homeWeek('2026-12-10', 1)
  assert.equal(monday.start, '2026-12-07')
  assert.deepEqual(monday.dates.slice(-1), ['2026-12-13'])
  assert.equal(monday.dates.length, 7)
  assert.equal(h.homeWeek('2026-12-10', 0).start, '2026-12-06')
  assert.equal(h.homeWeek('2026-12-10', 6).start, '2026-12-05')
  assert.equal(h.homeWeek('2026-12-07', 1).start, '2026-12-07')
})

test('pickTonight prefers the first recipe dish and counts the others', () => {
  const quick = { id: 'q', date: '2026-12-10', recipe: null, text: 'Toast' }
  const pick = h.pickTonight([quick, dish('a', '2026-12-10'), dish('b', '2026-12-10')])
  assert.equal(pick.entry.id, 'e-a')
  assert.equal(pick.moreCount, 2)
  assert.equal(h.pickTonight([quick]).entry, quick)
  assert.equal(h.pickTonight([quick]).moreCount, 0)
  assert.equal(h.pickTonight([]), null)
})

test('tonightKind tells today, tomorrow and later apart', () => {
  assert.equal(h.tonightKind('2026-12-10', '2026-12-10'), 'tonight')
  assert.equal(h.tonightKind('2026-12-11', '2026-12-10'), 'tomorrow')
  assert.equal(h.tonightKind('2026-12-31', '2026-12-30'), 'tomorrow')
  assert.equal(h.tonightKind('2027-01-02', '2026-12-30'), 'later')
})

test('firstFreeDay skips past days and planned days', () => {
  const dates = h.homeWeek('2026-12-10', 1).dates
  const byDate = new Map(dates.map((d) => [d, []]))
  byDate.set('2026-12-10', [dish('a', '2026-12-10')])
  byDate.set('2026-12-11', [dish('b', '2026-12-11')])
  assert.equal(h.firstFreeDay(dates, byDate, '2026-12-10'), '2026-12-12')
  byDate.set('2026-12-12', [dish('c', '2026-12-12')])
  byDate.set('2026-12-13', [dish('d', '2026-12-13')])
  assert.equal(h.firstFreeDay(dates, byDate, '2026-12-10'), null)
  assert.equal(h.firstFreeDay(dates, new Map(), '2026-12-10'), '2026-12-10')
})

test('rankIdeas excludes planned, ranks favourites then fewest cooks, caps at four', () => {
  const recipes = [
    recipe('plain-often'),
    recipe('plain-new'),
    recipe('fav', { is_favourite: true }),
    recipe('planned', { is_favourite: true }),
    recipe('plain-once'),
    recipe('plain-twice'),
  ]
  const ranked = h.rankIdeas(recipes, {
    plannedIds: new Set(['planned']),
    counts: { 'plain-often': 9, 'plain-once': 1, 'plain-twice': 2, fav: 5 },
    seed: '2026-12-10',
  })
  assert.deepEqual(
    ranked.map((r) => r.id),
    ['fav', 'plain-new', 'plain-once', 'plain-twice']
  )
})

test('rankIdeas breaks ties stably per seed', () => {
  const recipes = Array.from({ length: 8 }, (_, i) => recipe(`r${i}`))
  const options = { plannedIds: new Set(), counts: {} }
  const ids = (seed) =>
    h.rankIdeas(recipes, { ...options, seed }).map((r) => r.id)
  assert.deepEqual(ids('2026-12-10'), ids('2026-12-10'))
  assert.equal(ids('2026-12-10').length, 4)
  assert.notDeepEqual(ids('2026-12-10'), ids('2026-12-11'))
})

test('pickShoppingHint finds the first unshopped recipe dish from today', () => {
  const dates = h.homeWeek('2026-12-10', 1).dates
  const byDate = new Map(dates.map((d) => [d, []]))
  const quick = { id: 'q', date: '2026-12-10', recipe: null, text: 'Toast' }
  byDate.set('2026-12-08', [dish('past', '2026-12-08')])
  byDate.set('2026-12-10', [quick, dish('shopped', '2026-12-10', { shopped_at: 'x' })])
  byDate.set('2026-12-12', [dish('next', '2026-12-12')])
  assert.equal(h.pickShoppingHint(dates, byDate, '2026-12-10').id, 'e-next')
  assert.equal(h.isWeekShopped(dates, byDate, '2026-12-10'), false)
  byDate.set('2026-12-12', [dish('next', '2026-12-12', { shopped_at: 'x' })])
  assert.equal(h.pickShoppingHint(dates, byDate, '2026-12-10'), null)
  assert.equal(h.isWeekShopped(dates, byDate, '2026-12-10'), true)
  assert.equal(h.isWeekShopped(dates, new Map(), '2026-12-10'), false)
})

test('importSourceKind and importProgress read the job', () => {
  const job = (extra) => ({
    kind: 'url',
    source_url: null,
    progress_step_index: null,
    progress_step_count: null,
    ...extra,
  })
  assert.equal(h.importSourceKind(job({ source_url: 'https://www.instagram.com/reel/x' })), 'instagram')
  assert.equal(h.importSourceKind(job({ source_url: 'https://vm.tiktok.com/x' })), 'tiktok')
  assert.equal(h.importSourceKind(job({ source_url: 'https://example.com/r' })), 'web')
  assert.equal(h.importSourceKind(job({ source_url: 'nonsense' })), 'web')
  assert.equal(h.importSourceKind(job({ kind: 'text' })), 'text')
  assert.equal(h.importProgress(job()), null)
  assert.equal(h.importProgress(job({ progress_step_index: 1, progress_step_count: 4 })), 0.25)
})

test('recentImports keeps the newest three', () => {
  const jobs = [1, 2, 3, 4].map((n) => ({ id: `j${n}`, created_at: `2026-12-0${n}T10:00:00Z` }))
  assert.deepEqual(h.recentImports(jobs).map((j) => j.id), ['j4', 'j3', 'j2'])
})

test('formatDayShort gives a weekday and day number', () => {
  assert.equal(h.formatDayShort('2026-12-10', 'en'), 'Thu 10')
})

test('importBadgeLabel names the source', () => {
  const job = (extra) => ({ kind: 'url', source_url: null, ...extra })
  assert.equal(h.importBadgeLabel(job({ source_url: 'https://instagram.com/p/1' })), 'IG')
  assert.equal(h.importBadgeLabel(job({ source_url: 'https://tiktok.com/@a/video/1' })), 'TT')
  assert.equal(h.importBadgeLabel(job({ source_url: 'https://www.nytimes.com/r' })), 'N')
  assert.equal(h.importBadgeLabel(job({ kind: 'image' })), 'IMG')
  assert.equal(h.importBadgeLabel(job()), 'W')
})

test('planPath adds the week only when it is not the current one', () => {
  assert.equal(h.planPath('2026-12-07', '2026-12-07'), '/plan')
  assert.equal(h.planPath('2026-12-14', '2026-12-07'), '/plan?week=2026-12-14')
  assert.equal(h.planPath('2026-12-07', '2026-12-07', 'a b'), '/plan?swap=a%20b')
  assert.equal(
    h.planPath('2026-12-14', '2026-12-07', 'e1'),
    '/plan?week=2026-12-14&swap=e1'
  )
})
