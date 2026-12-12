import { defineConfig } from 'vitest/config';
import path from 'node:path';

// Vitest runs only pure TypeScript (src/core, and the widget model in src/widgets).
export default defineConfig({
  resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
  test: { include: ['src/core/**/*.test.ts', 'src/widgets/**/*.test.ts'] },
});
