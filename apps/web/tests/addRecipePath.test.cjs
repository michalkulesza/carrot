const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const path = require('node:path')
const { test } = require('node:test')
const ts = require('typescript')

const file = path.resolve(__dirname, '../src/routing/routeState.ts')
const source = ts.transpileModule(readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText
const module_ = { exports: {} }
const stubRequire = (id) => {
  if (id.startsWith('.') || id.startsWith('@carrot')) return {}
  return require(id)
}
new Function('exports', 'module', 'require', source)(
  module_.exports,
  module_,
  stubRequire
)
const { addRecipePath, parseAddRecipeFocus } = module_.exports

test('addRecipePath keeps legacy URLs', () => {
  assert.equal(addRecipePath(), '/recipe/new')
  assert.equal(addRecipePath('url'), '/recipe/new')
  assert.equal(addRecipePath('text'), '/recipe/new?mode=text')
})

test('addRecipePath carries focus', () => {
  assert.equal(addRecipePath('url', 'library'), '/recipe/new?focus=library')
  assert.equal(
    addRecipePath('text', 'library'),
    '/recipe/new?mode=text&focus=library'
  )
})

test('parseAddRecipeFocus accepts only known values', () => {
  assert.equal(parseAddRecipeFocus('library'), 'library')
  assert.equal(parseAddRecipeFocus('x'), null)
  assert.equal(parseAddRecipeFocus(null), null)
})
