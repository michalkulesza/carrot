const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const path = require('node:path')
const { test } = require('node:test')
const ts = require('typescript')

const file = path.resolve(
  __dirname,
  '../src/pages/RecipesPage/RecipePreview/helpers.ts'
)
const module_ = { exports: {} }
const source = ts.transpileModule(readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText
new Function('exports', 'module', source)(module_.exports, module_)
const { readPreviewId, withPreviewId, siteFromUrl, formatGrams } =
  module_.exports

test('readPreviewId reads the id and treats empty as closed', () => {
  assert.equal(readPreviewId('?preview=abc'), 'abc')
  assert.equal(readPreviewId('?sort=name&preview=abc&dir=asc'), 'abc')
  assert.equal(readPreviewId('?preview='), null)
  assert.equal(readPreviewId(''), null)
})

test('withPreviewId sets or removes only the preview param', () => {
  assert.equal(withPreviewId('', 'abc'), '?preview=abc')
  assert.equal(
    withPreviewId('?sort=name&dir=asc&diet=vegan', 'abc'),
    '?sort=name&dir=asc&diet=vegan&preview=abc'
  )
  assert.equal(
    withPreviewId('?preview=old&sort=name', 'new'),
    '?preview=new&sort=name'
  )
  assert.equal(withPreviewId('?preview=abc&sort=name', null), '?sort=name')
  assert.equal(withPreviewId('?preview=abc', null), '')
  assert.equal(withPreviewId('', null), '')
})

test('siteFromUrl returns the bare host or null', () => {
  assert.equal(siteFromUrl('https://www.instagram.com/p/x'), 'instagram.com')
  assert.equal(siteFromUrl('not a url'), null)
  assert.equal(siteFromUrl(null), null)
})

test('formatGrams rounds and handles missing values', () => {
  const t = (_key, { value }) => `${value} g`
  assert.equal(formatGrams(31.6, t, 'en'), '32 g')
  assert.equal(formatGrams(1234.4, t, 'de'), '1.234 g')
  assert.equal(formatGrams(null, t, 'en'), null)
})
