'use strict'

const fs = require('node:fs')
const { parseEnv } = require('node:util')

function nonEmpty(value) {
  return typeof value === 'string' ? value.trim() : ''
}

function createCredentialResolver({ env = process.env, envPath, buildConfigPath, store }) {
  let fileEnv = {}
  try {
    fileEnv = parseEnv(fs.readFileSync(envPath, 'utf8'))
  } catch (error) {
    if (error.code !== 'ENOENT') {
      console.warn('Could not read local API configuration; using other credential sources.')
    }
  }
  let buildEnv = {}
  if (buildConfigPath) {
    try {
      buildEnv = JSON.parse(fs.readFileSync(buildConfigPath, 'utf8'))
    } catch (error) {
      if (error.code !== 'ENOENT') {
        console.warn('Could not read bundled API configuration; using other credential sources.')
      }
    }
  }
  const environmentKey = nonEmpty(env.OPENROUTER_API_KEY) || nonEmpty(fileEnv.OPENROUTER_API_KEY)
  const model = (buildConfigPath ? nonEmpty(buildEnv?.OPENROUTER_MODEL)
    : nonEmpty(env.OPENROUTER_MODEL) || nonEmpty(fileEnv.OPENROUTER_MODEL)) || 'openrouter/free'

  // One encrypted record owns both the key and its provenance. Legacy raw keys
  // are user-managed; an update must never overwrite them.
  let pending = Promise.resolve()
  function serial(operation) {
    const result = pending.then(operation)
    pending = result.catch(() => {})
    return result
  }
  const bundledKey = buildEnv.privateBuild === 1 ? nonEmpty(buildEnv.OPENROUTER_API_KEY) : ''
  const buildKey = buildConfigPath ? bundledKey : environmentKey
  async function state() {
    const raw = await store.read()
    let value
    if (raw) {
      try { const parsed = JSON.parse(raw); if (parsed.format === 'smartL3arn.credential') value = parsed } catch { /* Legacy raw key. */ }
      value ??= { source: 'user', key: raw }
    }
    if (!value || value.source === 'build') {
      if (buildKey || value) {
        if (!value || value.key !== buildKey) {
          value = { format: 'smartL3arn.credential', source: 'build', key: buildKey }
          await store.write(JSON.stringify(value))
        }
      }
    }
    return value
  }
  function status() { return serial(async () => {
    const value = await state()
    const configured = !!value?.key && value.source !== 'disabled'
    return { configured, credentialSource: configured ? value.source === 'user' ? 'stored' : 'bundled' : null }
  }) }
  function read() { return serial(async () => {
    const value = await state()
    return value?.source === 'disabled' ? null : value?.key || null
  }) }
  function save(key) { return serial(() => store.write(JSON.stringify({ format: 'smartL3arn.credential', source: 'user', key }))) }
  function remove() { return serial(() => store.write(JSON.stringify({ format: 'smartL3arn.credential', source: 'disabled', key: '' }))) }
  function restore() { return serial(() => store.write(JSON.stringify({ format: 'smartL3arn.credential', source: 'build', key: buildKey }))) }
  return { status, read, save, remove, restore, model }
}

module.exports = { createCredentialResolver }
