import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import { VitePWA } from "vite-plugin-pwa";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";
import tsConfigPaths from "vite-tsconfig-paths";

const buildId =
  process.env.VERCEL_DEPLOYMENT_ID ??
  process.env.VERCEL_GIT_COMMIT_SHA ??
  Date.now().toString(36);

export default defineConfig({
  define: {
    __EVENTSHUB_BUILD_ID__: JSON.stringify(buildId),
  },

  css: {
    transformer: "lightningcss",
  },

  resolve: {
    alias: {
      "@": `${process.cwd()}/src`,
    },

    dedupe: [
      "react",
      "react-dom",
      "react/jsx-runtime",
      "react/jsx-dev-runtime",
      "@tanstack/react-query",
      "@tanstack/query-core",
    ],
  },

  optimizeDeps: {
    include: [
      "react",
      "react-dom",
      "react-dom/client",
      "react/jsx-runtime",
      "react/jsx-dev-runtime",
    ],

    ignoreOutdatedRequests: true,
  },

  plugins: [
    tailwindcss(),

    tsConfigPaths({
      projects: ["./tsconfig.json"],
    }),

    tanstackStart({
      importProtection: {
        behavior: "error",
        client: {
          files: ["**/server/**"],
          specifiers: ["server-only"],
        },
      },

      server: {
        entry: "server",
      },
    }),

    nitro({
      preset: "vercel",
      routeRules: {
        "/sw.js": {
          headers: {
            "Cache-Control": "no-cache, no-store, must-revalidate",
          },
        },
        "/manifest.webmanifest": {
          headers: {
            "Cache-Control": "no-cache, no-store, must-revalidate",
          },
        },
      },
    }),

    viteReact(),

    VitePWA({
      strategies: "injectManifest",
      srcDir: "src",
      filename: "sw.js",
      outDir: ".vercel/output/static",
      registerType: "autoUpdate",
      injectRegister: null,
      includeManifestIcons: false,

      devOptions: {
        enabled: true,
      },

      injectManifest: {
        globPatterns: ["manifest.webmanifest"],
      },

      manifest: {
        id: "/",
        name: "EventsHub",
        short_name: "EventsHub",
        description: "Discover, create and manage events across Nigeria.",

        start_url: "/",
        scope: "/",

        display: "standalone",
        orientation: "portrait",

        background_color: "#111111",
        theme_color: "#fbbf24",

        icons: [
          {
            src: "/icon-192.png",
            sizes: "192x192",
            type: "image/png",
          },
          {
            src: "/icon-512.png",
            sizes: "512x512",
            type: "image/png",
          },
          {
            src: "/apple-touch-icon.png",
            sizes: "180x180",
            type: "image/png",
          },
        ],
      },
    }),
  ],

  server: {
    host: "::",
    port: 8080,

    watch: {
      awaitWriteFinish: {
        stabilityThreshold: 1000,
        pollInterval: 100,
      },
    },
  },
});
