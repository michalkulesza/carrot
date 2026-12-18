const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const path = require('node:path')
const { test } = require('node:test')

const css = readFileSync(path.resolve(__dirname, '../src/index.css'), 'utf8')

// Top-level blocks of the stylesheet whose selector starts with `prefix`, found by brace matching.
const blocksFor = (prefix) => {
  const bodies = []
  let index = css.indexOf(prefix)
  while (index !== -1) {
    const open = css.indexOf('{', index)
    let depth = 1
    let end = open + 1
    while (depth > 0) {
      if (css[end] === '{') depth += 1
      if (css[end] === '}') depth -= 1
      end += 1
    }
    bodies.push(css.slice(open + 1, end - 1))
    index = css.indexOf(prefix, end)
  }
  return bodies
}

const declarations = (bodies) => {
  const tokens = {}
  for (const body of bodies) {
    for (const [, name, value] of body.matchAll(/--([\w-]+):\s*([^;]+);/g)) {
      tokens[name] = value.trim()
    }
  }
  return tokens
}

const light = declarations([
  ...blocksFor(':root,'),
  ...blocksFor('@theme {'),
  ...blocksFor('@theme static {'),
])
const dark = { ...light, ...declarations(blocksFor("[data-theme='dark'] {")) }
const modes = { light, dark }

const resolve = (tokens, name, seen = []) => {
  assert.ok(tokens[name], `token --${name} is not defined`)
  assert.ok(!seen.includes(name), `alias loop at --${name}`)
  const alias = tokens[name].match(/^var\(--([\w-]+)\)$/)
  return alias ? resolve(tokens, alias[1], [...seen, name]) : tokens[name]
}

const parseColor = (value) => {
  const hex = value.match(/^#([0-9a-f]{6})$/i)
  if (hex) {
    const n = parseInt(hex[1], 16)
    return { r: n >> 16, g: (n >> 8) & 255, b: n & 255, a: 1 }
  }
  const rgba = value.match(/^rgba?\(([^)]+)\)$/)
  assert.ok(rgba, `unsupported colour "${value}"`)
  const [r, g, b, a = 1] = rgba[1].split(',').map(Number)
  return { r, g, b, a }
}

const over = (fg, bg) => ({
  r: fg.r * fg.a + bg.r * (1 - fg.a),
  g: fg.g * fg.a + bg.g * (1 - fg.a),
  b: fg.b * fg.a + bg.b * (1 - fg.a),
  a: 1,
})

const luminance = ({ r, g, b }) => {
  const [lr, lg, lb] = [r, g, b].map((channel) => {
    const c = channel / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb
}

// A token name, or a literal hex such as #ffffff.
const colorOf = (tokens, ref) =>
  parseColor(ref.startsWith('#') ? ref : resolve(tokens, `color-${ref}`))

const ratio = (tokens, foreground, background) => {
  // Translucent backgrounds (dark tracks and tints) are composited over the card surface.
  const bg = over(
    colorOf(tokens, background),
    colorOf(tokens, 'surface-raised')
  )
  const fg = over(colorOf(tokens, foreground), bg)
  const [hi, lo] = [luminance(fg), luminance(bg)].sort((a, b) => b - a)
  return (hi + 0.05) / (lo + 0.05)
}

const TEXT = 4.5
const NON_TEXT = 3

const SURFACES = ['surface-page', 'surface-card', 'surface-raised', 'control']
const INK_TOKENS = ['ink', 'ink-body', 'ink-secondary', 'ink-tertiary']

// [foreground, background, minimum ratio]
const PAIRS = [
  ...INK_TOKENS.flatMap((ink) => SURFACES.map((s) => [ink, s, TEXT])),
  ['ink-secondary', 'control-hover', TEXT],
  // Menu hints and shortcuts (ink-secondary) on the panel gradient.
  ['ink-secondary', 'panel-from', TEXT],
  ['ink-secondary', 'panel-to', TEXT],
  ['ink-tertiary', 'panel-from', TEXT],
  ['ink-tertiary', 'panel-to', TEXT],
  ['fat-ink', 'surface-raised', TEXT],
  ['protein-ink', 'surface-raised', TEXT],
  ['action-foreground', 'action', TEXT],
  ['action-ink', 'surface-page', TEXT],
  ['action-ink', 'surface-card', TEXT],
  ['action-ink', 'surface-raised', TEXT],
  ['success-ink', 'surface-raised', TEXT],
  ['member-ink', 'member-a', TEXT],
  ['member-ink', 'member-b', TEXT],
  ['member-ink', 'member-c', TEXT],
  ['member-ink', 'sidebar-icon', TEXT],
  ['#ffffff', 'source-image-solid', TEXT],
  ['input-border', 'surface-page', NON_TEXT],
  ['input-border', 'surface-raised', NON_TEXT],
  ['input-border', 'surface-card', NON_TEXT],
  // Field errors (text-danger resolves to danger-ink in light mode).
  ['danger-ink', 'surface-raised', TEXT],
  ['danger-ink', 'surface-page', TEXT],
  ['danger-ink', 'panel-to', TEXT],
  ['toggle-off', 'surface-raised', NON_TEXT],
  ['toggle-off', 'surface-page', NON_TEXT],
  // Aisle chips and import-platform badges (colours built from template strings, see
  // dynamicTokens.test.cjs; they only exist in light mode because of `@theme static`).
  ...['produce', 'meat', 'dairy', 'pantry', 'frozen', 'other'].flatMap(
    (aisle) => [
      [`aisle-${aisle}-fg`, `aisle-${aisle}-bg`, TEXT],
      // The aisle title also sits on the plain white card.
      [`aisle-${aisle}-fg`, 'surface-raised', TEXT],
      [`aisle-${aisle}-fg`, 'surface-page', TEXT],
    ]
  ),
  ...['instagram', 'tiktok', 'youtube'].map((platform) => [
    `platform-${platform}-fg`,
    `platform-${platform}-bg`,
    TEXT,
  ]),
  // Website links reuse the Dairy aisle pair (covered above).
]

for (const [mode, tokens] of Object.entries(modes)) {
  test(`${mode}: colour pairs meet WCAG contrast`, () => {
    const failures = PAIRS.flatMap(([foreground, background, minimum]) => {
      const actual = ratio(tokens, foreground, background)
      return actual >= minimum
        ? []
        : [
            `${mode}: ${foreground} on ${background} is ${actual.toFixed(2)}, needs ${minimum}`,
          ]
    })
    assert.deepEqual(failures, [])
  })
}

test('placeholder resolves to a concrete colour in both modes', () => {
  for (const [mode, tokens] of Object.entries(modes)) {
    assert.match(
      resolve(tokens, 'field-placeholder'),
      /^#[0-9a-f]{6}$/i,
      `${mode}: field-placeholder`
    )
  }
})
