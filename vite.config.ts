import { defineConfig } from 'vitest/config';
import { resolve } from 'node:path';

// 1st pass: popup (HTML entry) + copies public/ (manifest.json, icons) into dist/.
export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
    sourcemap: false,
    // No modulepreload polyfill: it would add a fetch() call the extension never needs.
    modulePreload: { polyfill: false },
    rollupOptions: {
      input: { popup: resolve(import.meta.dirname, 'popup.html') },
    },
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    css: true,
  },
});
