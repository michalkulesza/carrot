const assert = require('node:assert/strict')
const path = require('node:path')
const { test } = require('node:test')
const { loadTs } = require('./loadTs.cjs')

const taxonomy = loadTs(
  path.resolve(__dirname, '../../../packages/shared/src/taxonomy/index.ts')
)
const { legacyRecipesRedirect, recipeFiltersPath, isSafeReturnPath } = loadTs(
  path.resolve(__dirname, '../src/routing/routeState.ts'),
  { '@carrot/shared/taxonomy': taxonomy, 'react-router-dom': {} }
)

const at = (pathname, search = '', hash = '') => ({ pathname, search, hash })

test('plain Home and non-recipe params are left alone', () => {
  assert.equal(legacyRecipesRedirect(at('/')), null)
  assert.equal(legacyRecipesRedirect(at('/', '?recipe=abc&step=0-1')), null)
  assert.equal(legacyRecipesRedirect(at('/', '?week=2026-01-05')), null)
})

test('legacy filter, sort and view params redirect to /recipes keeping search and hash', () => {
  for (const search of [
    '?q=soup',
    '?fav=1',
    '?favorites=1',
    '?tags=vegan',
    '?dish=main',
    '?time=quick',
    '?diet=vegan',
    '?protein=chicken',
    '?carb=rice',
    '?cuisine=italian',
    '?meal=dinner',
    '?method=baked',
    '?sort=time',
    '?dir=asc',
    '?view=grid',
  ]) {
    assert.equal(legacyRecipesRedirect(at('/', search)), `/recipes${search}`)
  }
  assert.equal(
    legacyRecipesRedirect(at('/', '?q=soup&recipe=abc', '#x')),
    '/recipes?q=soup&recipe=abc#x'
  )
})

test('other paths never redirect', () => {
  assert.equal(legacyRecipesRedirect(at('/recipes', '?q=soup')), null)
  assert.equal(legacyRecipesRedirect(at('/plan', '?q=soup')), null)
})

test('recipeFiltersPath targets /recipes and /recipes is a safe return path', () => {
  const filters = {
    q: 'soup',
    favourite: false,
    dishType: null,
    time: null,
    diet: new Set(),
    protein: new Set(),
    carb: new Set(),
    cuisine: new Set(),
    meal: new Set(),
    method: new Set(),
  }
  assert.equal(
    recipeFiltersPath({ search: '', hash: '' }, filters),
    '/recipes?q=soup'
  )
  global.window = { location: { origin: 'http://localhost' } }
  assert.equal(isSafeReturnPath('/recipes?q=soup'), true)
  delete global.window
})
