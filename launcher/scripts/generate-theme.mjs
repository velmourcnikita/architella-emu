// Generates src/theme.css from the palette in src/palette.ts — the single
// source of truth for the 6 presets × 14 tokens. Run directly
// (`node scripts/generate-theme.mjs`) or let the vite config call it on every
// build; the output is committed so tests and tsc can read it without a build.
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { transformSync } from 'esbuild'

const here = dirname(fileURLToPath(import.meta.url))
const src = readFileSync(join(here, '../src/palette.ts'), 'utf8')

// palette.ts is plain TS with no imports at module top level, so a CJS
// transform is enough to evaluate it here without a bundler.
const { code } = transformSync(src, { loader: 'ts', format: 'cjs' })
const module = { exports: {} }
new Function('module', 'exports', code)(module, module.exports)

const css = module.exports.generateThemeCss()
const target = join(here, '../src/theme.css')
writeFileSync(target, css)
console.log(`theme.css generated (${css.length} bytes)`)
