import { defineConfig } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'

export default defineConfig({
  plugins: [svelte()],
  build: {
    outDir: 'dist/bundles',
    emptyOutDir: true,
    lib: {
      entry: 'src/components/MessageBrowser.svelte',
      name: 'MessageBrowser',
      formats: ['iife'],
      fileName: () => 'message-browser.bundle.js'
    },
    rollupOptions: {
      output: {
        inlineDynamicImports: true
      }
    }
  }
})
