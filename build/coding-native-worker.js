/* Trusted adapter. Learner code runs only inside WASM or the Java interpreter. */
/* global API, BrowserFS, Doppio */
importScripts('./coding-runtime/shared.js')
const base = new URL('./coding-runtime/', self.location.href)
const MAX_OUTPUT = 65536
let output = '', diagnostics = ''
let outputBytes = 0
self.addEventListener('error', event => { event.preventDefault(); self.postMessage({ result: { status: 'runtime-error', diagnostics: String(event.message).slice(0, 4000), stdout: output, exitCode: 1 } }) })
function cleanDiagnostics(text) { return text.replace(/\x1b\[[0-9;]*m/g, '').split('\n').filter(line => !line.startsWith('> ')).join('\n').trim() }
function append(text, error = false) {
  if (text.length > MAX_OUTPUT || (outputBytes += new TextEncoder().encode(text).length) > MAX_OUTPUT) throw new Error('Output limit exceeded')
  if (error) diagnostics += text
  else output += text
}
async function bytes(name) {
  const response = await fetch(new URL(name, base))
  if (!response.ok) throw new Error('Runtime asset unavailable: ' + name)
  return response.arrayBuffer()
}
async function cRun(language, files, stdin) {
  let compiling = true
  const api = new API({ readBuffer: bytes, compileStreaming: async name => WebAssembly.compile(await bytes(name)),
    clang: 'clang22-noeh.wasm', lld: 'lld22-noeh.wasm', memfs: 'memfs.wasm', sysroot: 'sysroot22.tar',
    clangResourceInclude: '/lib/clang/22/include',
    clangExtraArgs: ['-internal-isystem', '/include/wasm32-wasip1/noeh/c++/v1', '-internal-isystem', '/include/wasm32-wasip1'],
    hostWrite: text => { if (compiling) append(text, true); else append(text) },
    lldLibdir: 'lib/wasm32-wasip1', lldFlags: ['--max-memory=268435456'],
    lldLibs: language === 'c' ? ['-lc', '-lclang_rt.builtins'] : ['-lc++', '-lc++abi', '-lc', '-lclang_rt.builtins'],
  })
  await api.ready
  const write = api.memfs.host_write.bind(api.memfs)
  api.memfs.host_write = (fd, ...args) => {
    const previous = api.memfs.hostWrite
    api.memfs.hostWrite = text => append(text, compiling || fd === 2)
    try { return write(fd, ...args) } finally { api.memfs.hostWrite = previous }
  }
  const input = language === 'c' ? 'main.c' : 'main.cpp'
  api.memfs.addFile(input, files[input])
  try {
    const clang = await api.getModule('clang22-noeh.wasm')
    await api.run(clang, 'clang', '-cc1', '-triple', 'wasm32-unknown-wasi', '-emit-obj', ...api.clangCommonArgs,
      language === 'c' ? '-std=c17' : '-std=c++17', '-O0', '-o', 'main.o', '-x', language === 'c' ? 'c' : 'c++', input)
    await api.link('main.o', 'main.wasm')
  } catch (error) {
    // Clang and wasm-ld reject source code with an exit code. Anything else is the toolchain failing.
    if (typeof error.code !== 'number' && error.message !== 'Output limit exceeded') {
      return { status: 'unavailable', diagnostics: String(error.message).slice(0, 4000), stdout: '', exitCode: 1 }
    }
    return { status: 'compile-error', diagnostics: cleanDiagnostics(diagnostics), stdout: '', exitCode: 1 }
  }
  const module = await WebAssembly.compile(api.memfs.getFileContents('main.wasm'))
  if (WebAssembly.Module.imports(module).some(i => !['wasi_snapshot_preview1', 'wasi_unstable'].includes(i.module))) {
    return { status: 'runtime-error', diagnostics: 'Unsupported host import', stdout: '', exitCode: 1 }
  }
  api.memfs.setStdinStr(stdin)
  const compilerDiagnostics = cleanDiagnostics(diagnostics)
  diagnostics = ''
  outputBytes = 0
  compiling = false
  self.postMessage({ stage: 'execute' })
  // Use the trusted App directly: API.run adds command echoes to stdout.
  let exitCode = 0
  try { await new API.App(module, api.memfs, 'main.wasm').run() }
  catch (error) {
    if (typeof error.code === 'number') exitCode = error.code
    else return { status: 'runtime-error', diagnostics: String(error.message), stdout: output, exitCode: 1 }
  }
  return { status: 'complete', diagnostics: [compilerDiagnostics, diagnostics].filter(Boolean).join('\n'), stdout: output, exitCode }
}
async function javaRun(files, stdin) {
  let allocated = 0, memoryBudget = 512 * 1024 * 1024, executingGuest = false
  self.__codingAllocate = bytes => {
    if (!Number.isFinite(bytes) || bytes < 0 || bytes > memoryBudget || executingGuest && (allocated += bytes) > memoryBudget) throw new Error('Memory allocation limit exceeded')
  }
  self.__codingArray = lengths => self.__codingAllocate(Math.max(0, typeof lengths === 'number' ? lengths : lengths[0]) * 16)
  const channel = new MessageChannel(), callbacks = []
  channel.port1.onmessage = () => callbacks.shift()?.()
  self.setImmediate = callback => { callbacks.push(callback); channel.port2.postMessage(0) }
  importScripts('./coding-runtime/browserfs.js', './coding-runtime/doppio.js')
  let uncaught = false
  const handleUncaught = Doppio.VM.Threading.JVMThread.prototype.handleUncaughtException
  Doppio.VM.Threading.JVMThread.prototype.handleUncaughtException = function (exception) {
    uncaught = true
    return handleUncaught.call(this, exception)
  }
  const index = await (await fetch(new URL('java-files.json', base))).json()
  const data = await Promise.all(index.map(async name => [name, new Uint8Array(await bytes('vendor/' + name))]))
  await new Promise((resolve, reject) => BrowserFS.configure({ fs: 'InMemory' }, error => error ? reject(error) : resolve()))
  const fs = BrowserFS.BFSRequire('fs'), Buffer = BrowserFS.BFSRequire('buffer').Buffer
  function mkdir(path) { if (!path || path === '/') return; mkdir(path.slice(0, path.lastIndexOf('/'))); if (!fs.existsSync(path)) fs.mkdirSync(path) }
  for (const [name, content] of data) {
    const path = '/sys/vendor/' + name.replace(/\.bin$/, '')
    mkdir(path.slice(0, path.lastIndexOf('/')))
    fs.writeFileSync(path, Buffer.from(content))
  }
  mkdir('/tmp'); mkdir('/work')
  fs.writeFileSync('/work/Main.java', files['Main.java'])
  const process = BrowserFS.BFSRequire('process')
  process.initializeTTYs()
  let inputBytes = Buffer.alloc(0)
  process.stdin.read = length => {
    const count = Math.min(length ?? inputBytes.length, inputBytes.length)
    const value = inputBytes.slice(0, count)
    inputBytes = inputBytes.slice(count)
    return value
  }
  process.chdir('/work')
  process.stdout.on('data', value => append(value.toString()))
  process.stderr.on('data', value => append(value.toString(), true))
  // No host JS, network or persistence capabilities are exposed to the guest.
  self.fetch = undefined; self.XMLHttpRequest = undefined; self.WebSocket = undefined
  function run(cls, args, executing = false) {
    return new Promise((resolve, reject) => new Doppio.VM.JVM({ doppioHomePath: '/sys', classpath: ['/work', '/sys/vendor/java_home/lib/tools.jar'], intMode: true }, (error, jvm) => {
      if (error) { reject(error); return }
      jvm.registerNatives({ 'doppio/JavaScript': { 'eval(Ljava/lang/String;)Ljava/lang/String;': thread => {
        thread.throwNewException('Ljava/lang/SecurityException;', 'Host access is disabled')
      } } })
      if (executing) { allocated = 0; executingGuest = true; memoryBudget = 256 * 1024 * 1024; self.postMessage({ stage: 'execute' }) }
      jvm.runClass(cls, args, resolve)
    }))
  }
  const compiled = await run('com.sun.tools.javac.Main', ['-encoding', 'UTF-8', '-d', '/work', '/work/Main.java'])
  if (compiled !== 0 || uncaught) return { status: 'compile-error', diagnostics, stdout: output, exitCode: compiled || 1 }
  output = ''; diagnostics = ''
  outputBytes = 0
  inputBytes = Buffer.from(stdin, 'utf8')
  uncaught = false
  const exitCode = await run('Main', [], true)
  return { status: exitCode === 0 && !uncaught ? 'complete' : 'runtime-error', diagnostics, stdout: output, exitCode: uncaught ? exitCode || 1 : exitCode }
}
self.onmessage = async ({ data }) => {
  try {
    const result = data.language === 'java' ? await javaRun(data.files, data.stdin) : await cRun(data.language, data.files, data.stdin)
    self.postMessage({ result })
  } catch (error) { self.postMessage({ result: { status: 'runtime-error', diagnostics: String(error.message).slice(0, 4000), stdout: output, exitCode: 1 } }) }
}
