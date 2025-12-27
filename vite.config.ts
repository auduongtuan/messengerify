import { defineConfig } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'

export default defineConfig({
  plugins: [svelte()],
  build: {
    outDir: 'dist/scripts',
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
