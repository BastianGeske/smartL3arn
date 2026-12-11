'use strict'

const fs = require('node:fs/promises')
const path = require('node:path')
const { promisify } = require('node:util')
const execFile = promisify(require('node:child_process').execFile)
const { listPackage } = require('@electron/asar')

const required = ['main.js', 'preload.js', 'electron/security.cjs', 'electron/openrouter.cjs',
  'electron/credentials.cjs', 'electron/usage.cjs', 'electron/diagnostics.cjs',
  'electron/atomic-file.cjs', 'electron/ai-limits.cjs', 'shared/math-notation.mjs',
    'shared/data-validation.mjs', 'shared/deck-covers.mjs', 'web-dist/index.html', 'build/icon.png']

async function unzip(args, maxBuffer) {
  try { return await execFile('unzip', args, { maxBuffer }) }
  catch { throw new Error('Could not inspect mobile archive; check archive format and unzip availability.') }
}

async function checkMobileArtifact(archive) {
  archive = path.resolve(archive)
  const { stdout } = await unzip(['-Z1', archive], 16 * 1024 * 1024)
  const entries = stdout.trim().split('\n')
  for (const entry of entries) {
    if (/(^|\/)\.env($|\.)/.test(entry)) throw new Error('Environment file found in mobile archive; contents hidden.')
    if (!/openrouter.*\.json$/.test(entry)) continue
    const { stdout: raw } = await unzip(['-p', archive, entry], 1024 * 1024)
    let config
    try { config = JSON.parse(raw) } catch { throw new Error('Invalid mobile AI configuration; contents hidden.') }
    if (config.OPENROUTER_API_KEY) throw new Error('Embedded credential found in mobile archive; contents hidden.')
  }
  return { archive, embeddedKey: false }
}

async function checkArtifact(resources) {
  if (/\.(ipa|aab|apk)$/i.test(resources)) return checkMobileArtifact(resources)
  let config
  try { config = JSON.parse(await fs.readFile(path.join(resources, 'openrouter-build-config.json'), 'utf8')) }
  catch { throw new Error('Could not read packaged model configuration; contents hidden.') }
  const privateBuild = config.privateBuild === 1
  if (config.OPENROUTER_API_KEY) throw new Error('Unexpected fields: embedded credential found; values hidden.')
  const allowed = privateBuild ? ['OPENROUTER_MODEL', 'OPENROUTER_API_KEY', 'privateBuild'] : ['OPENROUTER_MODEL']
  if (Object.keys(config).some(key => !allowed.includes(key)) || typeof config.OPENROUTER_MODEL !== 'string'
    || privateBuild && typeof config.OPENROUTER_API_KEY !== 'string') {
    throw new Error('Unexpected fields in packaged model configuration; values hidden.')
  }
  const files = listPackage(path.join(resources, 'app.asar')).map(name => name.replace(/^[/\\]/, '').replaceAll('\\', '/'))
  if (files.some(name => /(^|\/)\.env($|\.)/.test(name))) throw new Error('Environment file found in app archive; contents hidden.')
  const missing = required.filter(name => !files.includes(name))
  if (missing.length) throw new Error(`Missing runtime files: ${missing.join(', ')}`)
  const { DECK_COVERS } = await import('../shared/deck-covers.mjs')
  if (DECK_COVERS.some(cover => !files.includes(`web-dist/design/deck-${cover.id}.png`))) {
    throw new Error('Deck cover assets are incomplete.')
  }
  const loose = await fs.readdir(resources)
  if (loose.some(name => /^\.env($|\.)/.test(name))) throw new Error('Environment file found beside app archive; contents hidden.')
  return { resources, runtimeFiles: required.length, coverCount: DECK_COVERS.length, embeddedKey: privateBuild && !!config.OPENROUTER_API_KEY }
}

module.exports = { checkArtifact }

if (require.main === module) {
  const roots = process.argv.slice(2)
  if (!roots.length) {
    console.error('Usage: check-artifacts.cjs <mac Contents/Resources or Windows resources or IPA/AAB/APK> [...]')
    process.exitCode = 1
  } else {
    Promise.all(roots.map(checkArtifact)).then(results => results.forEach(result => console.log(JSON.stringify(result))))
      .catch(error => { console.error(error.message); process.exitCode = 1 })
  }
}
