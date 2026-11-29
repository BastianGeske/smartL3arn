'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const test = require('node:test')
const { createCredentialResolver } = require('./credentials.cjs')
function fixture(t, raw = null) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'smartl3arn-credentials-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  let value = raw
  const store = { read: async () => value, write: async next => { value = next } }
  const buildConfigPath = path.join(root, 'config.json')
  const envPath = path.join(root, '.env')
  const build = (key, model = 'test/model') => fs.writeFileSync(buildConfigPath, JSON.stringify({ privateBuild: 1, OPENROUTER_API_KEY: key, OPENROUTER_MODEL: model }))
  const resolver = (env = {}) => createCredentialResolver({ env, envPath, buildConfigPath: fs.existsSync(buildConfigPath) ? buildConfigPath : undefined, store })
  return { store, build, resolver, envPath, buildConfigPath }
}
test('first installation persists the private build key without exposing it in status', async t => {
  const f = fixture(t); f.build('build-key')
  assert.equal(await f.resolver().read(), 'build-key')
  assert.deepEqual(await f.resolver().status(), { configured: true, credentialSource: 'bundled' })
  assert.equal(JSON.parse(await f.store.read()).source, 'build')
})
test('an update replaces build-managed keys but preserves a user override', async t => {
  const f = fixture(t); f.build('first'); await f.resolver().read()
  f.build('second'); assert.equal(await f.resolver().read(), 'second')
  await f.resolver().save('ui-key'); f.build('third')
  assert.equal(await f.resolver({ OPENROUTER_API_KEY: 'runtime-key' }).read(), 'ui-key')
  assert.deepEqual(await f.resolver().status(), { configured: true, credentialSource: 'stored' })
})
test('an installed app uses its build configuration instead of runtime environment overrides', async t => {
  const f = fixture(t); f.build('private-build-key', 'private/model')
  const resolver = f.resolver({ OPENROUTER_API_KEY: 'runtime-key', OPENROUTER_MODEL: 'runtime/model' })
  assert.equal(await resolver.read(), 'private-build-key'); assert.equal(resolver.model, 'private/model')
})
test('removal survives restart and updates; explicit restore uses the latest build key', async t => {
  const f = fixture(t); f.build('first'); await f.resolver().read(); await f.resolver().remove()
  f.build('second'); const updated = f.resolver()
  assert.equal(await updated.read(), null)
  assert.deepEqual(await updated.status(), { configured: false, credentialSource: null })
  await updated.restore(); assert.equal(await updated.read(), 'second')
})
test('legacy encrypted raw keys remain user-owned', async t => {
  const f = fixture(t, 'legacy-ui-key'); f.build('build-key')
  assert.equal(await f.resolver().read(), 'legacy-ui-key')
  assert.equal((await f.resolver().status()).credentialSource, 'stored')
})
test('removed build configurations do not retain stale build keys', async t => {
  const f = fixture(t); f.build('old'); await f.resolver().read(); f.build('')
  assert.equal(await f.resolver().read(), null)
  assert.equal(f.resolver().model, 'test/model')
})
test('development environment bootstraps once and UI changes take precedence', async t => {
  const f = fixture(t)
  const resolver = f.resolver({ OPENROUTER_API_KEY: 'file-key', OPENROUTER_MODEL: 'local/model' })
  assert.equal(await resolver.read(), 'file-key'); assert.equal(resolver.model, 'local/model')
  await resolver.save('ui-key'); assert.equal(await resolver.read(), 'ui-key')
})
test('unmarked legacy packaged keys remain ignored', async t => {
  const f = fixture(t)
  fs.writeFileSync(f.buildConfigPath, JSON.stringify({ OPENROUTER_API_KEY: 'legacy-package-key', OPENROUTER_MODEL: 'test/model' }))
  assert.equal(await f.resolver().read(), null)
})
test('secure storage failure cannot silently fall back to an unprotected key', async t => {
  const f = fixture(t); f.build('build-key'); f.store.write = async () => { throw new Error('storage unavailable') }
  await assert.rejects(f.resolver().read(), /storage unavailable/)
})
test('concurrent initialization and removal leave credentials disabled', async t => {
  const f = fixture(t); f.build('build-key'); const resolver = f.resolver()
  await Promise.all([resolver.read(), resolver.remove()]); assert.equal(await resolver.read(), null)
})
