const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const path = require('node:path')
const { test } = require('node:test')
const { loadTs } = require('./loadTs.cjs')

const { formatDocumentTitle, getPageTitleKeys } = loadTs(
  path.resolve(__dirname, '../src/routing/pageTitle.ts')
)
const { SUPPORTED_LOCALES } = loadTs(
  path.resolve(__dirname, '../../../packages/shared/src/supportedLocales.ts')
)

test('every main route maps to its navigation title', () => {
  assert.deepEqual(getPageTitleKeys('/'), ['nav.home'])
  assert.deepEqual(getPageTitleKeys('/recipes'), ['nav.recipes'])
  assert.deepEqual(getPageTitleKeys('/recipes/'), ['nav.recipes'])
  assert.deepEqual(getPageTitleKeys('/plan'), ['nav.mealPlan'])
  assert.deepEqual(getPageTitleKeys('/shopping'), ['nav.shopping'])
})

test('Settings sub-routes name the sub-page first, then Settings', () => {
  assert.deepEqual(getPageTitleKeys('/settings'), ['nav.settings'])
  assert.deepEqual(getPageTitleKeys('/settings/allergies'), [
    'settings.allergiesTitle',
    'nav.settings',
  ])
  assert.deepEqual(getPageTitleKeys('/settings/household/abc-123'), [
    'settings.householdTitle',
    'nav.settings',
  ])
  assert.deepEqual(getPageTitleKeys('/settings/nope'), ['nav.settings'])
})

test('auth pages and the shared recipe have titles; unknown routes have none', () => {
  assert.deepEqual(getPageTitleKeys('/login'), ['auth.signIn'])
  assert.deepEqual(getPageTitleKeys('/register'), ['auth.createAccount'])
  assert.deepEqual(getPageTitleKeys('/verify'), ['auth.verifyTitle'])
  assert.deepEqual(getPageTitleKeys('/complete-profile'), [
    'auth.completeProfileTitle',
  ])
  assert.deepEqual(getPageTitleKeys('/r/some-token'), ['a11y.sharedRecipePage'])
  assert.deepEqual(getPageTitleKeys('/marketing'), [])
  assert.deepEqual(getPageTitleKeys('/anything/else'), [])
})

test('the document title joins the parts and ends with the app name', () => {
  assert.equal(
    formatDocumentTitle(['Allergies', 'Settings']),
    'Allergies \u00B7 Settings \u00B7 Carrot'
  )
  assert.equal(formatDocumentTitle([]), 'Carrot')
  assert.equal(formatDocumentTitle(['', 'Recipes']), 'Recipes \u00B7 Carrot')
})

test('every title key exists in every supported language', () => {
  const keys = [
    ...new Set(
      [
        '/',
        '/recipes',
        '/plan',
        '/shopping',
        '/settings',
        '/settings/allergies',
        '/settings/categories',
        '/settings/my-recipes',
        '/settings/household/x',
        '/login',
        '/register',
        '/verify',
        '/complete-profile',
        '/r/x',
      ].flatMap(getPageTitleKeys)
    ),
  ]
  for (const language of SUPPORTED_LOCALES) {
    const locale = JSON.parse(
      readFileSync(
        path.resolve(
          __dirname,
          `../../../packages/shared/src/locales/${language}.json`
        ),
        'utf8'
      )
    )
    for (const key of keys) {
      const value = key.split('.').reduce((node, part) => node?.[part], locale)
      assert.equal(typeof value, 'string', `${language}: ${key}`)
    }
  }
})
