import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// 2nd pass: content script as a single classic (IIFE) file — content scripts cannot be ES modules.
export default defineConfig({
  publicDir: false,
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    target: 'es2022',
    sourcemap: false,
    lib: {
      entry: resolve(import.meta.dirname, 'src/content/index.ts'),
      formats: ['iife'],
      name: 'ChintaiCompareContent',
      fileName: () => 'content.js',
    },
  },
});
