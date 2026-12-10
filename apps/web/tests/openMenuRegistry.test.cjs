const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const path = require('node:path')
const { test } = require('node:test')
const ts = require('typescript')

const load = (name, deps = {}) => {
  const file = path.resolve(__dirname, `../src/components/ContextMenu/${name}`)
  const module_ = { exports: {} }
  const source = ts.transpileModule(readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText
  new Function('exports', 'module', 'require', source)(
    module_.exports,
    module_,
    (id) => deps[id]
  )

  return module_.exports
}

const { registerOpenMenu } = load('openMenuRegistry.ts')
const { isOwnTrigger } = load('helpers.ts')

test('opening a menu closes the previous one', () => {
  const calls = []
  const unregisterA = registerOpenMenu(() => calls.push('a'))
  const unregisterB = registerOpenMenu(() => calls.push('b'))
  assert.deepEqual(calls, ['a'])
  unregisterA()
  const unregisterC = registerOpenMenu(() => calls.push('c'))
  assert.deepEqual(calls, ['a', 'b'])
  unregisterC()
  unregisterB()
  registerOpenMenu(() => calls.push('d'))
  assert.deepEqual(calls, ['a', 'b'])
})

test('own trigger matches the anchor box, other triggers and points do not', () => {
  const anchor = { left: 100, top: 50, right: 130, bottom: 80 }
  assert.equal(isOwnTrigger({ ...anchor }, anchor), true)
  assert.equal(
    isOwnTrigger({ left: 100, top: 150, right: 130, bottom: 180 }, anchor),
    false
  )
  const point = { left: 110, top: 60, right: 110, bottom: 60 }
  assert.equal(isOwnTrigger({ ...anchor }, point), false)
})
