// Uses vitest/config (not vite) so the `test` block is typed.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative base so a built game can be opened from any path.
  base: './',
  server: { host: true, port: 5173, strictPort: false },
  preview: { host: true, port: 4173, strictPort: false },
  build: {
    target: 'es2022',
    // rapier's wasm blob is large; silence the size warning.
    chunkSizeWarningLimit: 4000,
  },
  test: {
    // Unit tests only. tests/e2e/*.spec.ts belongs to Playwright — if vitest
    // globs those it crashes on test.describe from the wrong runner.
    include: ['tests/**/*.test.ts'],
    exclude: ['tests/e2e/**', 'node_modules/**'],
    // Some tests simulate hundreds of fights. The default 5 s fails on a busy machine, not on a bug.
    testTimeout: 60_000,
  },
});
