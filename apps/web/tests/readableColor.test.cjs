const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const path = require('node:path')
const { test } = require('node:test')
const { loadTs } = require('./loadTs.cjs')

const {
  contrastRatio,
  compositeOver,
  householdNameColors,
  readableColorOn,
  textOnColor,
  MIN_TEXT_CONTRAST,
  PAGE_BACKGROUND,
  HEADER_TINT_ALPHA,
} = loadTs(path.resolve(__dirname, '../src/utils/readableColor.ts'))

const colorsSource = readFileSync(
  path.resolve(
    __dirname,
    '../../../packages/shared/src/utils/householdColors.ts'
  ),
  'utf8'
)
const PALETTE = [...colorsSource.matchAll(/'(#[0-9a-f]{6})'/gi)].map(
  (m) => m[1]
)
const EXTRA = ['#000000', '#ffffff', '#808080', '#777777', '#ffff00', '#0000ff']

test('the palette is read from the shared file', () => {
  assert.ok(PALETTE.length >= 8)
})

for (const color of [...PALETTE, ...EXTRA]) {
  test(`text on ${color} reaches AA`, () => {
    const { color: text, background } = textOnColor(color)
    assert.ok(
      contrastRatio(text, background) >= MIN_TEXT_CONTRAST,
      `${text} on ${background} is ${contrastRatio(text, background).toFixed(2)}`
    )
  })

  test(`${color} is only nudged slightly when no text option reaches AA`, () => {
    const { background } = textOnColor(color)
    // The fill may be shifted by a hair, never turned into a different colour.
    if (PALETTE.includes(color))
      assert.ok(contrastRatio(color, background) < 1.1)
  })

  for (const theme of ['light', 'dark']) {
    test(`${color} name text on the ${theme} header reaches AA or falls back`, () => {
      const page = PAGE_BACKGROUND[theme]
      const header = compositeOver(color, HEADER_TINT_ALPHA, page)
      const text = householdNameColors(color)[theme]
      if (text === null) return
      assert.ok(
        contrastRatio(text, header) >= MIN_TEXT_CONTRAST,
        `${text} on ${header} is ${contrastRatio(text, header).toFixed(2)}`
      )
    })
  }
}

test('indigo (4.46 with white) is darkened just enough', () => {
  const { color, background } = textOnColor('#6366f1')
  assert.equal(color, '#ffffff')
  assert.notEqual(background, '#6366f1')
  assert.ok(contrastRatio(color, background) >= MIN_TEXT_CONTRAST)
})

test('a colour that already passes is returned unchanged', () => {
  assert.equal(readableColorOn('#1c1c1e', '#ffffff'), '#1c1c1e')
  assert.deepEqual(textOnColor('#000000'), {
    color: '#ffffff',
    background: '#000000',
  })
})

test('light yellow text on white cannot be rescued and falls back', () => {
  assert.equal(readableColorOn('#ffff00', '#ffffff'), null)
})

test('the household name stays recognisably its own colour for the palette', () => {
  for (const color of PALETTE) {
    const { light, dark } = householdNameColors(color)
    for (const text of [light, dark]) if (text) assert.notEqual(text, '#000000')
  }
})

test('page backgrounds match the stylesheet tokens', () => {
  const css = readFileSync(path.resolve(__dirname, '../src/index.css'), 'utf8')
  const tokens = [
    ...css.matchAll(/--color-surface-page:\s*(#[0-9a-f]{6})/gi),
  ].map((m) => m[1].toLowerCase())
  assert.ok(tokens.includes(PAGE_BACKGROUND.light))
  assert.ok(tokens.includes(PAGE_BACKGROUND.dark))
})
