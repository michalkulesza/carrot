const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const path = require('node:path')
const { test } = require('node:test')

const { loadTs } = require('./loadTs.cjs')

const css = readFileSync(path.resolve(__dirname, '../src/index.css'), 'utf8')
const { THEME_COLORS } = loadTs(path.resolve(__dirname, '../src/theme.ts'))

// `--color-surface-page` declared inside the block that starts with `selector`.
const surfacePageIn = (selector) => {
  const open = css.indexOf('{', css.indexOf(selector))
  let depth = 1
  let end = open + 1
  while (depth > 0) {
    if (css[end] === '{') depth += 1
    if (css[end] === '}') depth -= 1
    end += 1
  }
  const match = css
    .slice(open + 1, end - 1)
    .match(/--color-surface-page:\s*(#[0-9a-f]{6})\s*;/i)
  assert.ok(match, `${selector} declares --color-surface-page`)

  return match[1].toLowerCase()
}

// The browser's theme-color meta (and the pre-paint script) cannot read CSS variables, so
// theme.ts repeats the page surface; this keeps the copy and the stylesheet from drifting.
test('theme.ts browser colours mirror surface-page in both themes', () => {
  assert.equal(THEME_COLORS.light, surfacePageIn('@theme {'))
  assert.equal(THEME_COLORS.dark, surfacePageIn("[data-theme='dark'] {"))
})
