'use strict'
const fs = require('node:fs/promises')
const { atomicWrite } = require('./atomic-file.cjs')
function createAiLimits(file) {
  let pending = Promise.resolve()
  return () => {
    const result = pending.catch(() => {}).then(async () => {
      const now = Date.now(), date = new Date(now)
      const day = `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`
      let state = { day, count: 0, recent: [] }
      try { state = JSON.parse(await fs.readFile(file, 'utf8')) } catch (error) { if (error.code !== 'ENOENT') throw error }
      if (!Number.isSafeInteger(state.count) || state.count < 0 || !Array.isArray(state.recent) || !state.recent.every(Number.isFinite)) throw new Error('Invalid AI quota state')
      const recent = state.recent.filter(at => at > now - 60000)
      const count = state.day === day ? state.count : 0
      if (recent.length >= 10 || count >= 100) return false
      await atomicWrite(file, JSON.stringify({ day, count: count + 1, recent: [...recent, now] }))
      return true
    })
    pending = result
    return result
  }
}
module.exports = { createAiLimits }
