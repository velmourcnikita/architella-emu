import { defineConfig, type Plugin } from 'vite'
import { generateThemeCss } from './src/palette'

// theme.css is generated from src/palette.ts (the single source of truth for
// the 6 presets × 14 tokens) on every dev request and build, so the hand-written
// copy can never drift from the palette data.
function generateTheme(): Plugin {
  const virtualId = '\0generated-theme.css'
  return {
    name: 'architella-generate-theme',
    enforce: 'pre',
    resolveId(id) {
      if (id.endsWith('generated-theme.css')) return virtualId
    },
    load(id) {
      if (id === virtualId) return generateThemeCss()
    },
  }
}

export default defineConfig({
  // Relative asset URLs keep dist/index.html viewable directly from disk
  // and work unchanged under Tauri's custom protocol.
  base: './',
  plugins: [generateTheme()],
})
