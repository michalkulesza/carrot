const assert = require('node:assert/strict')
const { readdirSync, readFileSync } = require('node:fs')
const path = require('node:path')
const { test } = require('node:test')
const ts = require('typescript')

const SRC = path.resolve(__dirname, '../src')

// iOS Safari zooms the page when a focused field computes to under 16px, so every editable field
// must use `text-input` (16px) below the md breakpoint. A larger step or a variant from md up is fine.
const FIELD_TAGS = new Set(['input', 'textarea', 'select'])
// Components that forward `className` to a field, so their call sites are checked too.
const FIELD_WRAPPERS = new Set([
  'EditLine',
  'NumberInput',
  'AuthTextField',
  'ModalTextField',
])
// Wrappers whose own element has no size, so every call site must supply text-input.
const WRAPPERS_WITHOUT_SIZE = new Set(['EditLine', 'NumberInput'])
const NON_TEXT_INPUT_TYPES = new Set([
  'checkbox',
  'radio',
  'range',
  'file',
  'hidden',
  'button',
  'submit',
  'reset',
  'image',
  'color',
])
const SIZE =
  /^text-(micro|label|xs|meta|sm|body|input|subtitle|title|display|cook|cook-wide|base|lg|xl|\dxl)$/
const BIG_ENOUGH = new Set([
  'input',
  'subtitle',
  'title',
  'display',
  'cook',
  'cook-wide',
])
const DESKTOP_VARIANTS = new Set(['md', 'lg', 'xl', '2xl'])

const sourceFiles = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) return sourceFiles(full)

    return entry.name.endsWith('.tsx') ? [full] : []
  })

// String fragments of an expression; identifiers are expanded through same-file constants.
const fragments = (node, constants, seen = new Set()) => {
  const out = []
  const visit = (n) => {
    if (ts.isStringLiteralLike(n)) out.push(n.text)
    else if (ts.isTemplateExpression(n)) {
      out.push(n.head.text)
      n.templateSpans.forEach((span) => {
        visit(span.expression)
        out.push(span.literal.text)
      })

      return
    } else if (
      ts.isIdentifier(n) &&
      constants.has(n.text) &&
      !seen.has(n.text)
    ) {
      seen.add(n.text)
      out.push(...fragments(constants.get(n.text), constants, seen))
    }
    ts.forEachChild(n, visit)
  }
  visit(node)

  return out
}

const classTokens = (parts) =>
  parts
    .flatMap((part) => part.split(/\s+/))
    .filter((token) => token && !token.includes('${'))

const attribute = (element, name) =>
  element.attributes.properties.find(
    (property) => ts.isJsxAttribute(property) && property.name.text === name
  )

const forwardsClassName = (node) => {
  let found = false
  const visit = (n) => {
    if (ts.isIdentifier(n) && n.text === 'className') found = true
    ts.forEachChild(n, visit)
  }
  visit(node)

  return found
}

const checkField = (element, constants, label, requireSize = true) => {
  const className = attribute(element, 'className')
  const forwarded = className?.initializer
    ? forwardsClassName(className.initializer)
    : false
  const tokens = className?.initializer
    ? classTokens(
        fragments(
          ts.isJsxExpression(className.initializer)
            ? (className.initializer.expression ?? className.initializer)
            : className.initializer,
          constants
        )
      )
    : []
  if (tokens.includes('hidden') || tokens.includes('sr-only')) return []
  const unprefixed = []
  const problems = []
  for (const token of tokens) {
    const parts = token.split(':')
    const utility = parts.pop().replace(/^!/, '')
    // A smaller placeholder does not trigger iOS zoom; only the field's own size matters.
    if (parts.includes('placeholder')) continue
    if (!SIZE.test(utility)) continue
    const size = utility.slice(5)
    if (parts.length === 0) unprefixed.push(size)
    const fromMd = parts.some((variant) => DESKTOP_VARIANTS.has(variant))
    if (!fromMd && !BIG_ENOUGH.has(size))
      problems.push(`${label}: ${token} is under 16px on phones`)
  }
  // A field that forwards its className prop is checked where the wrapper is used.
  if (
    requireSize &&
    !forwarded &&
    !unprefixed.some((size) => BIG_ENOUGH.has(size))
  )
    problems.push(`${label}: no text-input (16px) below md`)

  return problems
}

const fieldProblems = () => {
  const problems = []
  for (const file of sourceFiles(SRC)) {
    const text = readFileSync(file, 'utf8')
    const sf = ts.createSourceFile(
      file,
      text,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX
    )
    const constants = new Map()
    const collect = (n) => {
      if (
        ts.isVariableDeclaration(n) &&
        ts.isIdentifier(n.name) &&
        n.initializer
      )
        constants.set(n.name.text, n.initializer)
      ts.forEachChild(n, collect)
    }
    collect(sf)
    const visit = (n) => {
      if (ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) {
        const tag = n.tagName.getText()
        const where = `${path.relative(SRC, file)}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}`
        const type = attribute(n, 'type')
        const typeText =
          type?.initializer && ts.isStringLiteral(type.initializer)
            ? type.initializer.text
            : null
        if (FIELD_TAGS.has(tag) && !NON_TEXT_INPUT_TYPES.has(typeText)) {
          problems.push(...checkField(n, constants, `${where} <${tag}>`))
        } else if (attribute(n, 'contentEditable')) {
          problems.push(
            ...checkField(n, constants, `${where} <${tag} contentEditable>`)
          )
        } else if (FIELD_WRAPPERS.has(tag)) {
          problems.push(
            ...checkField(
              n,
              constants,
              `${where} <${tag}>`,
              WRAPPERS_WITHOUT_SIZE.has(tag)
            )
          )
        }
      }
      ts.forEachChild(n, visit)
    }
    visit(sf)
  }

  return problems
}

test('every editable field is at least 16px below the md breakpoint', () => {
  assert.deepEqual(fieldProblems(), [])
})
