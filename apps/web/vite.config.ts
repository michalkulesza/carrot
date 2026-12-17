import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import type { Plugin } from 'vite'
import { sentryVitePlugin } from '@sentry/vite-plugin'
import themeBootPlugin from './vite/themeBootPlugin'

// Warms the connection to the image CDN so the first recipe photos start sooner.
const r2PreconnectPlugin = (origin: string | undefined): Plugin => ({
  name: 'r2-preconnect',
  transformIndexHtml() {
    if (!origin) return []
    try {
      return [
        {
          tag: 'link',
          attrs: {
            rel: 'preconnect',
            href: new URL(origin).origin,
            crossorigin: 'anonymous',
          },
          injectTo: 'head-prepend',
        },
      ]
    } catch {
      return []
    }
  },
})

const VENDOR_CHUNKS: [string, string[]][] = [
  [
    'react',
    [
      '/node_modules/react/',
      '/node_modules/react-dom/',
      '/node_modules/react-router',
      '/node_modules/scheduler/',
      '/node_modules/@remix-run/',
      '/node_modules/@tanstack/',
    ],
  ],
  ['sentry', ['/node_modules/@sentry']],
  [
    'heroui',
    [
      '/node_modules/@heroui/',
      '/node_modules/react-aria',
      '/node_modules/@react-aria/',
      '/node_modules/@react-stately/',
      '/node_modules/@react-types/',
      '/node_modules/@internationalized/',
    ],
  ],
  [
    'motion',
    [
      '/node_modules/framer-motion/',
      '/node_modules/motion-dom/',
      '/node_modules/motion-utils/',
    ],
  ],
]

const manualChunks = (id: string): string | undefined => {
  const path = id.replaceAll('\\', '/')
  return VENDOR_CHUNKS.find(([, needles]) =>
    needles.some((needle) => path.includes(needle))
  )?.[0]
}

export default defineConfig(({ mode }) => {
  // Not VITE_-prefixed on purpose: it must stay server-side (proxy target)
  // and never get bundled into client code, so the browser always talks to
  // the app's own origin (same-origin cookies, no API-side CORS changes).
  const env = loadEnv(mode, process.cwd(), '')
  const apiProxyTarget = env.API_PROXY_TARGET || 'http://localhost:8088'
  const sentryPlugin = sentryVitePlugin({
    org: 'michal-kulesza',
    project: 'carrot-web',
    authToken: env.SENTRY_AUTH_TOKEN,
    release: { name: env.SENTRY_RELEASE || undefined },
    telemetry: false,
    sourcemaps: { filesToDeleteAfterUpload: ['./dist/**/*.map'] },
  })

  return {
    build: {
      // 'hidden' emits maps for the Sentry upload without a public sourceMappingURL.
      sourcemap: 'hidden',
      rollupOptions: { output: { manualChunks } },
    },
    plugins: [
      themeBootPlugin(),
      r2PreconnectPlugin(env.VITE_R2_PUBLIC_URL),
      tailwindcss(),
      react(),
      sentryPlugin,
    ],
    server: {
      port: 5173,
      host: true,
      proxy: {
        '/api': {
          target: apiProxyTarget,
          changeOrigin: true,
        },
      },
    },
  }
})
