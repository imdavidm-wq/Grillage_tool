import { defineConfig } from 'vitest/config';
import preact from '@preact/preset-vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Single self-contained HTML file: works from GitHub Pages and from file:// (Addendum B).
export default defineConfig({
  base: './',
  plugins: [preact(), viteSingleFile()],
  build: { outDir: 'dist', target: 'es2022', assetsInlineLimit: 100_000_000 },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
});
