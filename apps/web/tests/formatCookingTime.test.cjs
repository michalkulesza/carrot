const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const path = require('node:path')
const { test } = require('node:test')
const ts = require('typescript')

const file = path.resolve(__dirname, '../src/utils/formatCookingTime.ts')
const module_ = { exports: {} }
const source = ts.transpileModule(readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText
new Function('exports', 'module', source)(module_.exports, module_)
const { formatCookingTime } = module_.exports

const en = require('../../../packages/shared/src/locales/en.json')

const t = (key, options = {}) => {
  const template = key.split('.').reduce((node, part) => node[part], en)
  return template.replace(/\{\{(\w+)\}\}/g, (_, name) => String(options[name]))
}

test('formats minutes only', () => {
  assert.equal(formatCookingTime(45, t), '45m')
})

test('formats whole hours', () => {
  assert.equal(formatCookingTime(60, t), '1h')
})

test('formats hours and minutes without a space before the unit', () => {
  assert.equal(formatCookingTime(150, t), '2h 30m')
})

test('formats null as empty string', () => {
  assert.equal(formatCookingTime(null, t), '')
})
