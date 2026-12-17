import { createHash } from 'node:crypto'
import type { HtmlTagDescriptor, Plugin } from 'vite'
import {
  FORCED_LIGHT_PATHS,
  FORCED_LIGHT_PATH_PREFIXES,
  THEME_COLORS,
  THEME_STORAGE_KEY,
} from '../src/theme'

// Runs before first paint, so it is plain ES5 with no imports; any failure falls back to light.
const buildThemeBootScript = () => {
  const storageKey = JSON.stringify(THEME_STORAGE_KEY)
  const exactPaths = JSON.stringify(FORCED_LIGHT_PATHS)
  const pathPrefixes = JSON.stringify(FORCED_LIGHT_PATH_PREFIXES)
  const colors = JSON.stringify(THEME_COLORS)

  return `(function () {
  var root = document.documentElement
  var theme = 'light'
  try {
    var path = location.pathname
    var forced =
      ${exactPaths}.indexOf(path) !== -1 ||
      ${pathPrefixes}.some(function (prefix) { return path.indexOf(prefix) === 0 })
    var stored = localStorage.getItem(${storageKey})
    var dark =
      !forced &&
      (stored === 'dark' ||
        (stored !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches))
    theme = dark ? 'dark' : 'light'
  } catch (e) {}
  root.dataset.theme = theme
  var meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', ${colors}[theme])
})()`
}

// Served as an external file (not inlined) so the CSP needs no 'unsafe-inline' for scripts.
// A plain blocking <script src> in <head> still runs before first paint.
const themeBootPlugin = (): Plugin => {
  const source = buildThemeBootScript()
  const hash = createHash('sha256').update(source).digest('hex').slice(0, 8)
  const devPath = '/theme-boot.js'
  const buildFileName = `assets/theme-boot-${hash}.js`
  let isBuild = false

  return {
    name: 'carrot-theme-boot',
    configResolved: (config) => {
      isBuild = config.command === 'build'
    },
    configureServer: (server) => {
      server.middlewares.use(devPath, (_req, res) => {
        res.setHeader('Content-Type', 'application/javascript')
        res.end(source)
      })
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: buildFileName, source })
    },
    transformIndexHtml: (): HtmlTagDescriptor[] => [
      {
        tag: 'meta',
        attrs: { name: 'theme-color', content: THEME_COLORS.light },
        injectTo: 'head-prepend',
      },
      {
        tag: 'script',
        attrs: { src: isBuild ? `/${buildFileName}` : devPath },
        injectTo: 'head-prepend',
      },
    ],
  }
}

export default themeBootPlugin
