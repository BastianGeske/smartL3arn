'use strict'
const { app, BrowserWindow } = require('electron')
const assert = require('node:assert/strict')
const fs = require('node:fs'), os = require('node:os'), path = require('node:path')
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'smartl3arn-runtime-probe-')))
async function main() {
  const { createServer } = await import('vite')
  const server = await createServer({ server: { host: '127.0.0.1', port: 5198, strictPort: true, hmr: false }, optimizeDeps: { noDiscovery: true, include: ['typescript', 'quickjs-emscripten-core', '@jitl/quickjs-wasmfile-release-sync'] } })
  await server.listen()
  await app.whenReady()
  const win = new BrowserWindow({ show: false, webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true } })
  win.webContents.on('console-message', event => { if (/Error|failed|wasm|JVM/i.test(event.message)) console.log(event.message.slice(0, 500)) })
  try {
    await win.loadURL('http://127.0.0.1:5198')
    const examples = {
      c: ['main.c', '#include <stdio.h>\nint main(void) { int n; scanf("%d", &n); printf("%d\\n", n+1); return 0; }'],
      cpp: ['main.cpp', '#include <iostream>\nint main() { int n; std::cin >> n; std::cout << n+1 << "\\n"; }'],
      javascript: ['main.js', 'console.log(Number(readline()) + 1)'],
      typescript: ['main.ts', 'const n: number = Number(readline()); console.log(n + 1)'],
      java: ['Main.java', 'import java.util.Scanner; public class Main { public static void main(String[] args) { Scanner s = new Scanner(System.in); System.out.println(s.nextInt()+1); } }'],
      html: ['index.html', '<main><h1>Hello</h1></main>'], css: ['style.css', 'main { color: rgb(255, 0, 0); }'],
    }
    const requested = process.argv.slice(2).filter(arg => !arg.startsWith('--'))
    for (const language of requested.length ? requested : Object.keys(examples)) {
      const [filename, code] = examples[language]
      const files = { [filename]: code }
      if (language === 'css') files['index.html'] = '<main>Hello</main>'
      const tests = language === 'html' ? [{ id: 'heading', kind: 'text', selector: 'h1', expected: 'Hello' }]
        : language === 'css' ? [{ id: 'color', kind: 'style', selector: 'main', property: 'color', expected: 'rgb(255, 0, 0)' }]
          : [{ id: 'increment', kind: 'console', stdin: '4\n', stdout: '5\n', exitCode: 0, trimEnd: false }]
      const task = { language, files, tests }
      const result = await win.webContents.executeJavaScript(`(async () => {
        const { runCoding } = await import('/src/services/coding/runner.ts');
        const task = ${JSON.stringify(task)};
        return runCoding(task, task.files, new AbortController().signal);
      })()`)
      console.log(language, JSON.stringify({ ...result, fingerprint: undefined }))
      assert.equal(result.status, 'complete', language + ' runtime')
      assert.ok(result.tests.length && result.tests.every(t => t.passed), language + ' tests')
    }
    if (process.argv.includes('--checks')) {
      const cases = [
        ['javascript', 'console.log(99)', 'complete', false],
        ['javascript', 'while (true) {}', 'timeout'],
        ['javascript', 'console.log(typeof window, typeof process, typeof fetch, typeof indexedDB)', 'complete', false],
        ['javascript', 'console.log("x".repeat(100000))', 'runtime-error'],
        ['javascript', 'console.log("😀".repeat(20000))', 'runtime-error'],
        ['typescript', 'const value: number = "wrong"; console.log(value)', 'compile-error'],
        ['c', 'int main( {', 'compile-error'],
        ['java', 'public class Main { public static void main(String[] args) { byte[] values = new byte[1000000000]; System.out.println(values.length); } }', 'runtime-error'],
        ['java', 'public class Main { public static void main(String[] args) throws Exception { System.out.println(doppio.JavaScript.eval("1 + 1")); } }', 'runtime-error'],
        ['java', 'public class Main { public static void main(String[] args) { System.out.println(5); throw new RuntimeException("failure after output"); } }', 'runtime-error'],
      ]
      for (const [language, source, status, passed] of cases) {
        const task = { language, files: { [examples[language][0]]: source }, tests: [{ id: 'case', kind: 'console', stdin: '', stdout: '5\n', exitCode: 0, trimEnd: false }] }
        const result = await win.webContents.executeJavaScript(`(async () => { const {runCoding}=await import('/src/services/coding/runner.ts'); const task=${JSON.stringify(task)}; return runCoding(task, task.files, new AbortController().signal) })()`)
        assert.equal(result.status, status, language + ' failure classification: ' + result.diagnostics)
        if (passed !== undefined) assert.equal(result.tests.every(t => t.passed), passed)
        console.log(language + ': ' + status + ' handled')
      }
      const cancelled = await win.webContents.executeJavaScript(`(async()=>{const {runCoding}=await import('/src/services/coding/runner.ts');const abort=new AbortController();abort.abort();const task={language:'javascript',files:{'main.js':'while(true){}'},tests:[{id:'stop',kind:'console',stdin:'',stdout:'',exitCode:0,trimEnd:false}]};return runCoding(task,task.files,abort.signal)})()`)
      assert.equal(cancelled.status, 'cancelled')
      console.log('Cancellation handled')
    }
  } finally { win.destroy(); await server.close() }
}
main().then(() => app.exit(0), error => { console.error(error); app.exit(1) })
