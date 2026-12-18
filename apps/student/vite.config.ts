import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

import { publicSite } from "../../packages/shared/src/site/vitePlugin.ts";

export default defineConfig({
  // The student portal is the one search engines may list: sign-in, /privacy, and /terms.
  plugins: [react(), tailwindcss(), publicSite({ indexable: true })],
  build: {
    // Off on purpose: a source map would publish the readable source next to the bundle.
    sourcemap: false,
  },
  server: {
    // One port per portal (student 3000, faculty 3001, admin 3002, superadmin 3003), so all
    // four run side by side; the API's dev stack allows exactly these origins.
    port: 3000,
    strictPort: true,
    // File events do not cross a Docker bind mount on Windows or macOS; the API repo's
    // `make up` sets this for the client containers.
    watch: process.env.VITE_WATCH_POLLING ? { usePolling: true, interval: 300 } : undefined,
  },
  test: {
    environment: "jsdom",
    // Bound jsdom concurrency so coverage runs remain reliable on developer machines and CI.
    maxWorkers: 2,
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
