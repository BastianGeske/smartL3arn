import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

const previewHash = createHash('sha256').update(readFileSync(new URL('./build/coding-preview.js', import.meta.url), 'utf8').replace(/\r\n?/g, '\n')).digest('base64')

export default defineConfig(({ command }) => ({
  base: './',
  publicDir: 'build',
  define: { __CODING_PREVIEW_HASH__: JSON.stringify(previewHash) },
  plugins: [vue(), { name: 'coding-preview-policy', transformIndexHtml: html => (command === 'build' ? html.replace(' http://localhost:* ws://localhost:*', '') : html).replace("script-src 'self' 'wasm-unsafe-eval'", `script-src 'self' 'wasm-unsafe-eval' 'sha256-${previewHash}'`) }],
  build: {
    target: 'safari15',
    outDir: 'web-dist',
    emptyOutDir: true,
  },
  test: {
    environment: 'jsdom',
    // Node's own localStorage would hide the jsdom one in newer Node versions.
    execArgv: ['--no-experimental-webstorage'],
    setupFiles: ['./src/test/setup.ts'],
    // IndexedDB transactions need real event-loop turns (setImmediate in jsdom).
    fakeTimers: { toFake: ['Date', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'performance'] },
    include: ['src/**/*.test.ts'],
  },
}))
