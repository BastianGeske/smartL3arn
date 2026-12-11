'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { atomicWrite } = require('./atomic-file.cjs')
const { createAiLimits } = require('./ai-limits.cjs')
async function root(t) { const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'roadmap-')); t.after(() => fs.rm(dir, { recursive: true, force: true })); return dir }
test('concurrent atomic writes produce the last complete document without temporary files', async t => {
  const dir = await root(t), target = path.join(dir,'data.json')
  await Promise.all(Array.from({ length: 20 }, (_, i) => atomicWrite(target, JSON.stringify({ i, text: 'X'.repeat(10000) }))))
  assert.equal(JSON.parse(await fs.readFile(target)).i, 19)
  assert.deepEqual(await fs.readdir(dir), ['data.json'])
})
test('AI quotas reserve concurrently and survive restarts, then reset on the next local day', async t => {
  const file = path.join(await root(t), 'quota.json'), reserve = createAiLimits(file)
  const results = await Promise.all(Array.from({ length: 15 }, reserve))
  assert.equal(results.filter(Boolean).length, 10)
  assert.equal(await createAiLimits(file)(), false)
  const now = new Date(), day = `${now.getFullYear()}-${now.getMonth()+1}-${now.getDate()}`
  await atomicWrite(file, JSON.stringify({ day, count: 100, recent: [] }))
  assert.equal(await reserve(), false)
  await atomicWrite(file, JSON.stringify({ day: 'old', count: 100, recent: [] }))
  assert.equal(await reserve(), true)
})
test('Android request templates are produced from the shared request contract', async t => {
  const dir = await root(t)
  const { writeAiTemplates } = await import('../scripts/write-ai-templates.mjs')
  const { buildEvaluationRequest } = await import('../shared/ai-request.mjs')
  await writeAiTemplates(dir)
  const templates = JSON.parse(await fs.readFile(path.join(dir, 'ai-request-templates.json')))
  assert.equal(Object.keys(templates).length, 12)
  const expected = buildEvaluationRequest({ deckName: '', question:'Q', referenceAnswer:'R', userAnswer:'A', language:'de', evaluationScope:'criteria', criteria:[{id:'criterion',description:'Criterion'}] },'openrouter/free').body
  assert.deepEqual(templates['de:criteria'], expected)
})
test('fuses are prepared but are not attached to the packaging hook', () => {
  const { options } = require('../scripts/prepare-electron-fuses.cjs')
  const { FuseV1Options: O } = require('@electron/fuses')
  assert.equal(options[O.RunAsNode], false)
  assert.equal(options[O.EnableEmbeddedAsarIntegrityValidation], true)
  assert.equal(require('../package.json').build.afterPack, './scripts/embed-openrouter-config.cjs')
})

test('Linux basic_text rejects stored credentials without deleting them', async t => {
  const { createCredentialStore } = require('./openrouter.cjs')
  const file = path.join(await root(t), 'key')
  await fs.writeFile(file, 'ciphertext')
  const store = createCredentialStore({ fs: require('node:fs'), filePath: file, safeStorage: {
    getSelectedStorageBackend: () => 'basic_text', isEncryptionAvailable: () => true,
  } })
  await assert.rejects(store.write('sentinel'), error => error.code === 'secure-storage-unavailable')
  await assert.rejects(store.read(), error => error.code === 'secure-storage-unavailable')
  assert.equal(await fs.readFile(file, 'utf8'), 'ciphertext')
})
