'use strict'
const fs = require('node:fs/promises')
const path = require('node:path')
const { randomUUID } = require('node:crypto')
const pending = new Map()
function atomicWrite(file, content) {
  const job = (pending.get(file) || Promise.resolve()).catch(() => {}).then(async () => {
    await fs.mkdir(path.dirname(file), { recursive: true })
    const temporary = `${file}.${randomUUID()}.tmp`
    let handle
    try {
      handle = await fs.open(temporary, 'wx', 0o600)
      await handle.writeFile(content, 'utf8'); await handle.sync(); await handle.close(); handle = undefined
      await fs.rename(temporary, file)
    } finally { if (handle) await handle.close(); await fs.rm(temporary, { force: true }) }
  })
  pending.set(file, job)
  void job.finally(() => { if (pending.get(file) === job) pending.delete(file) }).catch(() => {})
  return job
}
module.exports = { atomicWrite }
