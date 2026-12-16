const { readFileSync } = require('node:fs')
const { createRequire } = require('node:module')
const path = require('node:path')
const { pathToFileURL } = require('node:url')

const SRC = path.resolve(__dirname, '../src')

/** Compiles src/index.css with Tailwind and returns the CSS for the given class candidates. */
const compileCss = async (candidates = []) => {
  // @tailwindcss/node is a dependency of @tailwindcss/vite, not of this package.
  const viteRequire = createRequire(require.resolve('@tailwindcss/vite'))
  const { compile } = await import(
    pathToFileURL(viteRequire.resolve('@tailwindcss/node')).href
  )
  const compiler = await compile(
    readFileSync(path.join(SRC, 'index.css'), 'utf8'),
    {
      base: SRC,
      onDependency() {},
    }
  )

  return compiler.build(candidates)
}

module.exports = { compileCss, SRC }
