const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const path = require('node:path')
const { test } = require('node:test')
const ts = require('typescript')

const load = (relative) => {
  const file = path.resolve(__dirname, '../src', relative)
  const module_ = { exports: {} }
  const source = ts.transpileModule(readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText
  new Function('exports', 'module', source)(module_.exports, module_)

  return module_.exports
}

const { getAriaSort, STRETCHED_HIT_AREA, SURFACE_FOCUS_RING } = load(
  'components/RecipesTable/helpers.ts'
)

test('getAriaSort maps the column direction to aria-sort', () => {
  assert.equal(getAriaSort(null), 'none')
  assert.equal(getAriaSort('asc'), 'ascending')
  assert.equal(getAriaSort('desc'), 'descending')
})

test('the stretched hit area and surface ring are literal Tailwind classes', () => {
  assert.match(STRETCHED_HIT_AREA, /after:absolute/)
  assert.match(STRETCHED_HIT_AREA, /after:inset-0/)
  assert.match(
    SURFACE_FOCUS_RING,
    /has-\[\[data-primary-action\]:focus-visible\]/
  )
})
