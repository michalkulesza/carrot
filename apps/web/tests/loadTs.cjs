const { existsSync, readFileSync } = require('node:fs')
const path = require('node:path')
const ts = require('typescript')

const CANDIDATES = ['.ts', '/index.ts']

const SHARED_PREFIX = '@carrot/shared/'
const SHARED_SRC = path.resolve(__dirname, '../../../packages/shared/src')

const resolveSource = (from, request) => {
  const base = request.startsWith(SHARED_PREFIX)
    ? path.join(SHARED_SRC, request.slice(SHARED_PREFIX.length))
    : path.resolve(path.dirname(from), request)
  const found = [base, ...CANDIDATES.map((ext) => base + ext)].find(
    (candidate) => candidate.endsWith('.ts') && existsSync(candidate)
  )
  if (!found) throw new Error(`Cannot resolve ${request} from ${from}`)

  return found
}

/** Transpiles a TypeScript module and its relative imports so node:test can exercise it. */
const loadTs = (file, aliases = {}) => {
  const module_ = { exports: {} }
  const source = ts.transpileModule(readFileSync(file, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
    },
  }).outputText
  const localRequire = (request) =>
    request in aliases
      ? aliases[request]
      : loadTs(resolveSource(file, request), aliases)
  new Function('exports', 'module', 'require', source)(
    module_.exports,
    module_,
    localRequire
  )

  return module_.exports
}

module.exports = { loadTs }
