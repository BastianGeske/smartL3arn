// Bound defined WASM memories before compiling a trusted toolchain module.
// Learner executables get their own lower bound from wasm-ld.
export function limitWasmMemory(input, maximumPages = 8192) {
  const bytes = new Uint8Array(input), chunks = [bytes.subarray(0, 8)]
  let offset = 8
  function read() { let value = 0, shift = 0, b; do { b = bytes[offset++]; value += (b & 127) * 2 ** shift; shift += 7 } while (b & 128); return value }
  function encode(value) { const out = []; do { const b = value & 127; value = Math.floor(value / 128); out.push(b | (value ? 128 : 0)) } while (value); return out }
  while (offset < bytes.length) {
    const start = offset, id = bytes[offset++], size = read(), end = offset + size
    if (id !== 5) { chunks.push(bytes.subarray(start, end)); offset = end; continue }
    const count = read(), section = [...encode(count)]
    for (let index = 0; index < count; index++) {
      const flags = read(), initial = read(), previousMax = flags & 1 ? read() : maximumPages
      if (flags & ~1 || initial > maximumPages) throw new Error('Unsupported compiler memory configuration')
      section.push(1, ...encode(initial), ...encode(Math.min(maximumPages, previousMax)))
    }
    chunks.push(new Uint8Array([5, ...encode(section.length), ...section]))
    offset = end
  }
  const output = new Uint8Array(chunks.reduce((size, chunk) => size + chunk.length, 0))
  let next = 0
  for (const chunk of chunks) { output.set(chunk, next); next += chunk.length }
  return output
}
