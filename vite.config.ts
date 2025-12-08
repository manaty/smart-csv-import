import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { resolve } from 'path';

export default defineConfig({
  plugins: [svelte()],
  build: {
    lib: {
      entry: {
        index: resolve(__dirname, 'src/index.ts'),
        'core/index': resolve(__dirname, 'src/core/index.ts'),
        'svelte/index': resolve(__dirname, 'src/svelte/index.ts'),
      },
      formats: ['es'],
    },
    rollupOptions: {
      external: ['svelte', 'papaparse'],
      output: {
        preserveModules: true,
        preserveModulesRoot: 'src',
      },
    },
    outDir: 'dist',
    emptyOutDir: true,
  },
  resolve: {
    alias: {
      $lib: resolve(__dirname, './src'),
    },
  },
});
