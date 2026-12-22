// Bundles the runner for Node. Vite does it because content files are found with import.meta.glob.
import { defineConfig } from 'vite';

export default defineConfig({
  publicDir: false, logLevel: 'error',
  build: { ssr: 'src/game/headless/cli.ts', outDir: 'node_modules/.cache/sim', target: 'node20', minify: false },
});
