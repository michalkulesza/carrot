import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { sentryVitePlugin } from "@sentry/vite-plugin";
import themeBootPlugin from "./vite/themeBootPlugin";

export default defineConfig(({ mode }) => {
  // Not VITE_-prefixed on purpose: it must stay server-side (proxy target)
  // and never get bundled into client code, so the browser always talks to
  // the app's own origin (same-origin cookies, no API-side CORS changes).
  const env = loadEnv(mode, process.cwd(), "");
  const apiProxyTarget = env.API_PROXY_TARGET || "http://localhost:8088";
  const sentryPlugin = sentryVitePlugin({
    org: "michal-kulesza",
    project: "carrot-web",
    authToken: env.SENTRY_AUTH_TOKEN,
    release: { name: env.SENTRY_RELEASE || undefined },
    telemetry: false,
    sourcemaps: { filesToDeleteAfterUpload: ['./dist/**/*.map'] },
  });

  return {
    build: {
      // 'hidden' emits maps for the Sentry upload without a public sourceMappingURL.
      sourcemap: 'hidden',
    },
    plugins: [themeBootPlugin(), tailwindcss(), react(), sentryPlugin],
    server: {
      port: 5173,
      host: true,
      proxy: {
        "/api": {
          target: apiProxyTarget,
          changeOrigin: true,
        },
      },
    },
  };
});
