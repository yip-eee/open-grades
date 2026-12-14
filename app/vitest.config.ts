import { defineConfig } from 'vitest/config';
import path from 'node:path';

// Vitest runs only pure TypeScript (src/core, the widget model in src/widgets, and storage with native modules mocked).
export default defineConfig({
  resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
  test: { include: ['src/core/**/*.test.ts', 'src/widgets/**/*.test.ts', 'src/theme/**/*.test.ts', 'src/storage/**/*.test.ts', 'src/sync/portal-scripts.test.ts', 'src/server/**/*.test.ts'] },
});
