'use strict'
const path = require('node:path')
const { embedIosOpenRouterConfig } = require('./embed-ios-openrouter-config.cjs')
// The generated asset is outside Capacitor's public/ WebView directory.
embedIosOpenRouterConfig({ projectDir: path.resolve(__dirname, '..'), resourcesDir: process.argv[2] })
  .then(() => import('./write-ai-templates.mjs')).then(module => module.writeAiTemplates(process.argv[2]))
  .catch(() => { console.error('Could not prepare private Android AI configuration.'); process.exitCode = 1 })
