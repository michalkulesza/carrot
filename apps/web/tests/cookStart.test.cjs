const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const path = require('node:path')
const { test } = require('node:test')
const ts = require('typescript')

const file = path.resolve(
  __dirname,
  '../src/components/RecipeDetailModal/cookStart.ts'
)
const module_ = { exports: {} }
const source = ts.transpileModule(readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText
new Function('exports', 'module', source)(module_.exports, module_)
const { findCookStepIndex, chooseCookStartIndex } = module_.exports

const steps = [
  { componentIndex: 0, stepIndex: 0 },
  { componentIndex: 0, stepIndex: 1 },
  { componentIndex: 1, stepIndex: 0 },
  { componentIndex: 1, stepIndex: 1 },
]

test('finds a step in the flattened list across components', () => {
  assert.equal(findCookStepIndex(steps, { componentIndex: 1, stepIndex: 1 }), 3)
  assert.equal(findCookStepIndex(steps, { componentIndex: 2, stepIndex: 0 }), -1)
  assert.equal(findCookStepIndex(steps, null), -1)
})

test('requested step beats the saved position', () => {
  assert.equal(
    chooseCookStartIndex(steps, { componentIndex: 1, stepIndex: 0 }, 3),
    2
  )
})

test('falls back to the clamped saved position', () => {
  assert.equal(chooseCookStartIndex(steps, null, 9), 3)
  assert.equal(chooseCookStartIndex(steps, undefined, undefined), 0)
  assert.equal(
    chooseCookStartIndex(steps, { componentIndex: 9, stepIndex: 9 }, 1),
    1
  )
})

test('step navigation is consumed once per location key', () => {
  const { isNewStepNavigation, stepNavigationToken } = module_.exports
  assert.equal(isNewStepNavigation(null, 'a', null), false)
  assert.equal(isNewStepNavigation(null, 'a', '0-1'), true)
  const token = stepNavigationToken('a', '0-1')
  assert.equal(isNewStepNavigation(token, 'a', '0-1'), false)
  assert.equal(isNewStepNavigation(token, 'b', '0-1'), true)
})
