import react from "@vitejs/plugin-react";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";

/**
 * The built page is published in two places: GitHub Pages, and a private page
 * inside Claude that serves it from a sandboxed frame. A plain deferred script
 * and a plain stylesheet link load the same way in both, so the module and
 * crossorigin attributes Vite writes on its own two tags are taken off.
 */
function plainTags(): Plugin {
  return {
    name: "plain-tags",
    enforce: "post",
    transformIndexHtml: (html) =>
      html
        .replace('<script type="module" crossorigin src="./assets/', '<script defer src="./assets/')
        .replace('<link rel="stylesheet" crossorigin href="./assets/', '<link rel="stylesheet" href="./assets/'),
  };
}

export default defineConfig({
  /* Relative paths, so the build works under any address: /headrooms/ on Pages, or inside Claude. */
  base: "./",
  plugins: [react(), plainTags()],
  build: {
    /* Keep the stylesheet a file of its own rather than text inside the script. */
    cssCodeSplit: false,
    rollupOptions: {
      output: {
        /* One script, not a module, with fixed names so each publish replaces the last. */
        format: "iife",
        entryFileNames: "assets/app.js",
        assetFileNames: "assets/app[extname]",
      },
    },
  },
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}"],
    restoreMocks: true,
  },
});
