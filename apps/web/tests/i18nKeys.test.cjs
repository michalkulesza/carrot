const assert = require('node:assert/strict')
const { readFileSync, readdirSync } = require('node:fs')
const path = require('node:path')
const { test } = require('node:test')

const webRoot = path.resolve(__dirname, '..')
const srcRoot = path.join(webRoot, 'src')
const enPath = path.resolve(
  webRoot,
  '../../packages/shared/src/locales/en.json'
)

const flatten = (value, prefix = '', out = new Set()) => {
  for (const [key, child] of Object.entries(value)) {
    const full = prefix ? `${prefix}.${key}` : key
    out.add(full)
    if (child && typeof child === 'object') flatten(child, full, out)
  }

  return out
}

const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) return walk(full)

    return /\.(ts|tsx)$/.test(entry.name) ? [full] : []
  })

// Literal keys only: t('a.b'), t("a.b"), i18nKey="a.b" / i18nKey='a.b'.
// Template literals and variables are dynamic and skipped.
const KEY_PATTERNS = [
  /(?<![\w.$])t\(\s*(['"])([^'"`$\n]+?)\1/g,
  /i18nKey=(['"])([^'"`$\n{}]+?)\1/g,
]
const PLURAL_SUFFIXES = ['zero', 'one', 'two', 'few', 'many', 'other']

test('every literal translation key used in web src exists in en.json', () => {
  const keys = flatten(JSON.parse(readFileSync(enPath, 'utf8')))
  const exists = (key) =>
    keys.has(key) || PLURAL_SUFFIXES.some((s) => keys.has(`${key}_${s}`))
  const missing = []
  for (const file of walk(srcRoot)) {
    const source = readFileSync(file, 'utf8')
    for (const pattern of KEY_PATTERNS) {
      for (const match of source.matchAll(pattern)) {
        const key = match[2]
        // Plain words/sentences are not keys (e.g. a `t(` inside prose).
        if (!/^[A-Za-z0-9_]+(\.[A-Za-z0-9_]+)+$/.test(key)) continue
        if (!exists(key)) {
          missing.push(`${path.relative(webRoot, file)}: ${key}`)
        }
      }
    }
  }
  assert.deepEqual(missing, [])
})
