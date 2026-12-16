import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/server.ts'],
  format: ['esm'],
  target: 'node22',
  noExternal: ['@lesfric/contracts'],
  sourcemap: true,
  clean: true,
  outDir: 'dist',
});
