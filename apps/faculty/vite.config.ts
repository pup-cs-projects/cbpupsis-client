import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

import { publicSite } from "../../packages/shared/src/site/vitePlugin.ts";

export default defineConfig({
  // Search engines stay out of this portal (robots.txt and the noindex tag).
  plugins: [react(), tailwindcss(), publicSite({ indexable: false })],
  build: {
    // Off on purpose: a source map would publish the readable source next to the bundle.
    sourcemap: false,
  },
  server: {
    // One port per portal (student 3000, faculty 3001, admin 3002, superadmin 3003), so all
    // four run side by side; the API's dev stack allows exactly these origins.
    port: 3001,
    strictPort: true,
    // File events do not cross a Docker bind mount on Windows or macOS; the API repo's
    // `make up` sets this for the client containers.
    watch: process.env.VITE_WATCH_POLLING ? { usePolling: true, interval: 300 } : undefined,
  },
  test: {
    environment: "jsdom",
    // Authenticated page flows include full axe scans on slower CI workers.
    testTimeout: 15_000,
    // Bound jsdom concurrency so coverage runs remain reliable on developer machines and CI.
    maxWorkers: 2,
    fsModuleCache: false,
    setupFiles: ["./src/test/setup.ts"],
    css: false,
    coverage: {
      provider: "v8",
      reporter: ["text", "lcov"],
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/main.tsx", "src/test/**", "src/**/*.test.{ts,tsx}"],
    },
  },
});
