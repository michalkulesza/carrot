const assert = require('node:assert/strict')
const { readdirSync, readFileSync } = require('node:fs')
const path = require('node:path')
const { test } = require('node:test')

const { compileCss, SRC } = require('./tailwindCompile.cjs')

// Modules that build `var(--color-...)` names from template strings. Tailwind only emits a
// theme variable it sees used literally, so every name these produce must be declared in an
// `@theme static` block; this test checks that and that no other module adds such a builder.
const DYNAMIC_BUILDERS = [
  'pages/ShoppingListPage/aisles.ts',
  'components/AddRecipeModal/importSources.ts',
]

const css = readFileSync(path.join(SRC, 'index.css'), 'utf8')

const sourceFiles = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) return sourceFiles(full)

    return /\.(ts|tsx)$/.test(entry.name) ? [full] : []
  })

// Expands `const build = (token) => ({ x: `var(--color-a-${token}-bg)` })` with every
// `build('name')` call in the same module, without executing the module.
const dynamicTokenNames = () =>
  DYNAMIC_BUILDERS.flatMap((file) => {
    const source = readFileSync(path.join(SRC, file), 'utf8')
    const builder = source.match(/const (\w+) = \((\w+): string\)/)
    assert.ok(builder, `${file}: no builder function found`)
    const [, fn, param] = builder
    const templates = [
      ...source.matchAll(
        new RegExp(
          'var\\((--color-[\\w-]*)\\$\\{' + param + '\\}([\\w-]*)\\)',
          'g'
        )
      ),
    ]
    const args = [...source.matchAll(new RegExp(fn + "\\('([\\w-]+)'\\)", 'g'))]
    assert.ok(
      templates.length > 0 && args.length > 0,
      `${file}: nothing to expand`
    )

    return args.flatMap(([, arg]) =>
      templates.map(([, head, tail]) => head + arg + tail)
    )
  })

// Text of the blocks whose header matches `header` (brace matched).
const blocks = (header) => {
  const found = []
  for (const match of css.matchAll(header)) {
    const open = css.indexOf('{', match.index)
    let depth = 1
    let end = open + 1
    while (depth > 0) {
      if (css[end] === '{') depth += 1
      if (css[end] === '}') depth -= 1
      end += 1
    }
    found.push(css.slice(open + 1, end - 1))
  }

  return found.join('\n')
}

test('no module outside the registry builds colour names from templates', () => {
  const offenders = sourceFiles(SRC)
    .map((file) => path.relative(SRC, file).replace(/\\/g, '/'))
    .filter((file) => !DYNAMIC_BUILDERS.includes(file))
    .filter((file) =>
      /--color-[\w-]*\$\{|--color-['"`]\s*\+/.test(
        readFileSync(path.join(SRC, file), 'utf8')
      )
    )
  assert.deepEqual(offenders, [])
})

test('every dynamically built colour exists in both themes', () => {
  const names = dynamicTokenNames()
  assert.ok(names.length >= 18 + 8)
  const light = blocks(/@theme static\s*\{/g)
  const dark = blocks(/\[data-theme='dark'\]\s*\{/g)
  const missing = names.flatMap((name) => [
    ...(light.includes(`${name}:`) ? [] : [`light ${name}`]),
    ...(dark.includes(`${name}:`) ? [] : [`dark ${name}`]),
  ])
  assert.deepEqual(missing, [])
})

test('every dynamically built colour reaches the compiled light theme', async () => {
  // No candidate uses these names literally, so only `@theme static` keeps them.
  const output = await compileCss([])
  const start = output.indexOf('@layer theme {')
  const themeLayer = output.slice(start, output.indexOf('}\n}', start))
  const missing = dynamicTokenNames().filter(
    (name) => !themeLayer.includes(`${name}:`)
  )
  assert.deepEqual(missing, [])
})
