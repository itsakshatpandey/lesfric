import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/** Builds the note editor into the Android app's assets, as one script and one stylesheet. */
export default defineConfig({
  plugins: [react()],
  define: { 'process.env.NODE_ENV': '"production"' },
  publicDir: false,
  build: {
    outDir: '../android/feature/record/src/main/assets',
    emptyOutDir: false,
    lib: {
      entry: 'src/android-editor/main.tsx',
      formats: ['iife'],
      name: 'lesfricEditor',
      fileName: () => 'editor.js',
      cssFileName: 'editor',
    },
  },
});
