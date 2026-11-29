'use strict'
const assert = require('node:assert/strict'), test = require('node:test')
test('compiler memory patch enforces a maximum in the actual WASM engine', async () => {
  const { limitWasmMemory } = await import('../scripts/limit-wasm-memory.mjs')
  const wasm = new Uint8Array([0,97,115,109,1,0,0,0, 5,3,1,0,1, 7,10,1,6,109,101,109,111,114,121,2,0])
  const { instance } = await WebAssembly.instantiate(limitWasmMemory(wasm, 2))
  assert.equal(instance.exports.memory.grow(1), 1)
  assert.throws(() => instance.exports.memory.grow(1), RangeError)
  assert.throws(() => limitWasmMemory(wasm, 0), /memory configuration/)
})
