import { createRequire } from 'node:module'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const require = createRequire(import.meta.url)
const csp = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data:; connect-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'"

export default defineConfig({
  base: './',
  plugins: [react(), {
    name: 'workbench-content-security',
    apply: 'build',
    transformIndexHtml() { return [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: csp }, injectTo: 'head-prepend' }] },
  }],
  // The default browser export uses document.createElement, which is unavailable in workers.
  resolve: { alias: { 'decode-named-character-reference': require.resolve('decode-named-character-reference') } },
  worker: { format: 'es' },
  build: { rolldownOptions: { output: { codeSplitting: { groups: [
    { name: 'editor', test: /node_modules[/\\](?:@codemirror|@lezer|codemirror|crelt|style-mod|w3c-keyname)[/\\]/ },
    { name: 'react', test: /node_modules[/\\](?:react|react-dom|scheduler)[/\\]/ },
  ] } } } },
})
