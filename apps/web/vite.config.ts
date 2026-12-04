import { resolve } from "node:path"
import tailwindcss from "@tailwindcss/vite"
import { tanstackRouter } from "@tanstack/router-plugin/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    // Writes src/routeTree.gen.ts from src/routes, and splits each page into its own chunk. Before react().
    tanstackRouter({ target: "react", autoCodeSplitting: true }),
    react(),
    tailwindcss(),
  ],
  server: {
    host: true,
    port: 5190,
    strictPort: true,
    allowedHosts: true,
    // The Python server (apps/server) owns /api, the audio under /files and the public /v1. Proxying keeps the app
    // single-origin, which is also how it will run when the server serves the built app (or Electron loads it).
    proxy: {
      "/api": "http://127.0.0.1:8790",
      "/files": "http://127.0.0.1:8790",
      "/v1": "http://127.0.0.1:8790",
    },
  },
  resolve: {
    alias: {
      "@": resolve(import.meta.dirname, "./src"),
    },
  },
})
