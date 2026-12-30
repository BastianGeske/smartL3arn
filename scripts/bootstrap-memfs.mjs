import { readFile, writeFile, access } from 'node:fs/promises'
import vm from 'node:vm'
// The upstream release omits the modern MemFS binary. Bootstrap it with the
// original MemFS and the release's real Clang, using only the small C sysroot.
export async function bootstrapMemfs(root) {
  try { await access(root + 'memfs.wasm'); return } catch { /* Bootstrap once. */ }
  const context = { console, WebAssembly, TextEncoder, TextDecoder, performance, setTimeout, Uint8Array }
  vm.createContext(context)
  vm.runInContext(await readFile(root + 'shared.js', 'utf8') + '\nthis.APIClass = API;', context)
  const tar = await readFile(root + 'sysroot22.tar')
  const parts = []
  for (let offset = 0; offset + 512 <= tar.length;) {
    const header = tar.subarray(offset, offset + 512)
    const name = header.subarray(0, 100).toString().replace(/\0.*$/, '')
    if (!name) break
    const size = parseInt(header.subarray(124, 136).toString().replace(/\0.*$/, '').trim(), 8) || 0
    const end = offset + 512 + Math.ceil(size / 512) * 512
    if (!name.includes('c++') && !name.includes('/eh/') && !name.includes('libc++')) parts.push(tar.subarray(offset, end))
    offset = end
  }
  parts.push(Buffer.alloc(1024))
  const subset = Buffer.concat(parts)
  const api = new context.APIClass({
    readBuffer: async () => subset,
    compileStreaming: async name => WebAssembly.compile(await readFile(root + name)),
    memfs: 'memfs-bootstrap', sysroot: 'sysroot22.tar', clang: 'clang22-noeh', lld: 'lld22-noeh',
    clangResourceInclude: '/lib/clang/22/include', clangExtraArgs: ['-internal-isystem', '/include/wasm32-wasip1'],
    hostWrite: s => process.stdout.write(s), lldFlags: [],
  })
  await api.ready
  const clang = await api.getModule('clang22-noeh')
  api.memfs.addFile('stb_sprintf.h', await readFile(root + 'stb_sprintf.h', 'utf8'))
  for (const [input, obj, extra] of [['memfs.c', 'memfs.o', []], ['stb_sprintf.h', 'stb.o', ['-DSTB_SPRINTF_IMPLEMENTATION']]]) {
    api.memfs.addFile(input, await readFile(root + input, 'utf8'))
    await api.run(clang, 'clang', '-cc1', '-triple', 'wasm32-unknown-wasi', '-emit-obj', ...api.clangCommonArgs,
      '-O2', '-Wno-unused-parameter', ...extra, '-o', obj, '-x', 'c', input)
  }
  const lld = await api.getModule('lld22-noeh')
  await api.run(lld, 'wasm-ld', '--no-entry', '--export-dynamic', '--allow-undefined', '--initial-memory=4194304',
    '-Llib/wasm32-wasip1', 'memfs.o', 'stb.o', '-lc', '-o', 'memfs-new')
  await writeFile(root + 'memfs', api.memfs.getFileContents('memfs-new'))
}
