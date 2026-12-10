const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const path = require('node:path')
const { test } = require('node:test')
const ts = require('typescript')

const load = (rel, deps = {}) => {
  const file = path.resolve(__dirname, rel)
  const module_ = { exports: {} }
  const source = ts.transpileModule(readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText
  const req = (id) => deps[id] ?? require(id)
  new Function('exports', 'module', 'require', source)(module_.exports, module_, req)

  return module_.exports
}

const theme = load('../src/theme.ts')
const { shouldShowGetApp } = load('../src/components/GetAppScreen/getAppScreen.ts', {
  '../../theme': theme,
})

test('shows on app pages when not dismissed', () => {
  assert.equal(shouldShowGetApp('/', false), true)
  assert.equal(shouldShowGetApp('/login', false), true)
})

test('hidden on shared recipe links and marketing', () => {
  assert.equal(shouldShowGetApp('/r/abc', false), false)
  assert.equal(shouldShowGetApp('/marketing', false), false)
})

test('hidden once dismissed', () => {
  assert.equal(shouldShowGetApp('/', true), false)
})
