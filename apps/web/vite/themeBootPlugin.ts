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

const themeBootPlugin = (): Plugin => ({
  name: 'carrot-theme-boot',
  transformIndexHtml: (): HtmlTagDescriptor[] => [
    {
      tag: 'meta',
      attrs: { name: 'theme-color', content: THEME_COLORS.light },
      injectTo: 'head',
    },
    { tag: 'script', children: buildThemeBootScript(), injectTo: 'head' },
  ],
})

export default themeBootPlugin
