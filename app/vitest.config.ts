import { defineConfig } from 'vitest/config';
import path from 'node:path';

// Vitest runs only the pure TypeScript in src/core (no React Native imports).
export default defineConfig({
  resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
  test: { include: ['src/core/**/*.test.ts'] },
});
