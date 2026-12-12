import { defineConfig } from 'vite'

export default defineConfig({
  // Relative asset URLs keep dist/index.html viewable directly from disk
  // and work unchanged under Tauri's custom protocol.
  base: './',
})
