// Local, public runtime assets only. No environment variables or credentials.
import { mkdir, cp, writeFile, readFile, access, readdir, rename, rm } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('../', import.meta.url))
const output = root + 'build/coding-runtime/'
const cache = root + 'node_modules/.cache/smartl3arn-coding/'
await mkdir(output, { recursive: true })
const base = 'https://github.com/cppstudio-io/wasm-clang-runtime/releases/download/v0.1.0/'
const source = 'https://raw.githubusercontent.com/cppstudio-io/wasm-clang-runtime/4e04be62628cf3cc22529c53d6ba58ad14639569/'
const pins = JSON.parse(await readFile(new URL('./coding-downloads.sha256.json', import.meta.url), 'utf8'))
async function download(url, name, directory = output) {
  const expected = pins[name]
  if (!expected) throw new Error('Unpinned runtime: ' + name)
  const saved = cache + 'downloads/' + name
  await mkdir(cache + 'downloads/', { recursive: true })
  let valid = false
  try { valid = createHash('sha256').update(await readFile(saved)).digest('hex') === expected } catch { /* Missing cache. */ }
  if (!valid) {
    await rm(saved, { force: true })
    const response = await fetch(url)
    if (!response.ok) throw new Error(`Runtime download failed: ${name} (${response.status})`)
    const bytes = new Uint8Array(await response.arrayBuffer())
    if (createHash('sha256').update(bytes).digest('hex') !== expected) throw new Error('Runtime hash mismatch: ' + name)
    const temporary = saved + '.tmp'
    try { await writeFile(temporary, bytes); await rename(temporary, saved) } finally { await rm(temporary, { force: true }) }
  }
  await mkdir(directory, { recursive: true })
  await cp(saved, directory + name)
}
for (const name of ['clang22-noeh', 'lld22-noeh', 'sysroot22.tar']) await download(base + name, name)
for (const name of ['shared.js', 'LICENSE', 'LICENSE.llvm', 'NOTICE']) {
  await download(source + (name === 'shared.js' ? 'src/' : '') + name, name)
}
await download('https://binji.github.io/wasm-clang/memfs', 'memfs-bootstrap')
for (const name of ['memfs.c', 'stb_sprintf.h']) await download(source + 'src/memfs/' + name, name)
const { bootstrapMemfs } = await import('./bootstrap-memfs.mjs')
await bootstrapMemfs(output)
const { limitWasmMemory } = await import('./limit-wasm-memory.mjs')
// Capacitor answers paths without an extension with index.html, so every served file needs one.
for (const name of ['clang22-noeh', 'lld22-noeh', 'memfs']) {
  const source = await access(output + name).then(() => name, () => name + '.wasm')
  const limited = limitWasmMemory(await readFile(output + source))
  if (!WebAssembly.validate(limited)) throw new Error('Invalid bounded compiler asset: ' + name)
  await writeFile(output + name + '.wasm', limited)
  await rm(output + name, { force: true })
}
// Expose the upstream App for execution without API.run's command echoes.
const shared = await readFile(output + 'shared.js', 'utf8')
if (!shared.includes('API.App = App')) await writeFile(output + 'shared.js', shared.replace('return API;', 'API.App = App;\nreturn API;'))
await download('https://unpkg.com/doppiojvm@0.5.0/dist/dev/doppio.js', 'doppio-original.js', cache)
const doppio = await readFile(cache + 'doppio-original.js', 'utf8')
if (createHash('sha256').update(doppio).digest('hex') !== '3fc3c25e87ca3291a177e544629e2c65ae21d3fc0cded51a8a7dc3e742939129') throw new Error('Unexpected Doppio source hash')
// Conservative allocation accounting in generated guest object/array
// constructors. The worker owns these hooks; Java cannot invoke host JS.
if (!doppio.includes('function getRef() {')) throw new Error('Unsupported Doppio runtime revision')
await writeFile(output + 'doppio.js', doppio.replace('function getRef() {', 'function getRef() { self.__codingAllocate(512);')
  .replaceAll('this.array = new ', 'self.__codingArray(lengths); this.array = new ')
  .replaceAll('newObj.array = ', 'self.__codingArray(this.array.length); newObj.array = '))
await cp(root + 'node_modules/browserfs/dist/browserfs.min.js', output + 'browserfs.js')
await download('https://github.com/plasma-umass/doppio_jcl/releases/download/v3.2/java_home.tar.gz', 'java-home.tar.gz', cache)
const { extractJavaRuntime } = await import('./extract-java-runtime.mjs')
await extractJavaRuntime(await readFile(cache + 'java-home.tar.gz'), output + 'vendor')
await download('https://unpkg.com/doppiojvm@0.5.0/dist/doppio.jar', 'doppio.jar', cache)
const jar = await readFile(cache + 'doppio.jar')
if (createHash('sha256').update(jar).digest('hex') !== 'b7110d7effb254708a0651c641958b513030b51ee3974b607c9426397277a435') throw new Error('Unexpected Doppio class hash')
await writeFile(output + 'vendor/java_home/lib/doppio.jar', jar)
for (const entry of await readdir(output + 'vendor', { recursive: true, withFileTypes: true })) {
  const file = (entry.parentPath ?? entry.path) + '/' + entry.name
  if (entry.isFile() && !entry.name.includes('.')) await rename(file, file + '.bin')
}
const javaFiles = (await readdir(output + 'vendor', { recursive: true, withFileTypes: true }))
  .filter(entry => entry.isFile()).map(entry => (entry.parentPath ?? entry.path).slice((output + 'vendor/').length) + '/' + entry.name)
  .map(name => name.replace(/^\//, '')).filter(name => name.startsWith('java_home/') && !name.endsWith('.d.ts')).sort()
await writeFile(output + 'java-files.json', JSON.stringify(javaFiles))
await download('https://unpkg.com/doppiojvm@0.5.0/LICENSE', 'LICENSE.doppio')
await cp(root + 'node_modules/browserfs/LICENSE', output + 'LICENSE.browserfs')
const assets = {}
for (const name of ['clang22-noeh.wasm', 'lld22-noeh.wasm', 'sysroot22.tar', 'memfs.wasm', 'shared.js', 'doppio.js', 'browserfs.js']) {
  assets[name] = createHash('sha256').update(await readFile(output + name)).digest('hex')
}
for (const name of javaFiles) assets['vendor/' + name] = createHash('sha256').update(await readFile(output + 'vendor/' + name)).digest('hex')
await writeFile(output + 'manifest.json', JSON.stringify({ version: 'coding-1', assets }, null, 2))
console.log('Local coding runtimes prepared. No credentials included.')
