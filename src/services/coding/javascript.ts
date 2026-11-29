import { newQuickJSWASMModuleFromVariant, newVariant } from 'quickjs-emscripten-core'
import variant from '@jitl/quickjs-wasmfile-release-sync'
import wasmUrl from '@jitl/quickjs-wasmfile-release-sync/wasm?url'

export async function executeJavaScript(source: string, stdin: string) {
  const engine = await newQuickJSWASMModuleFromVariant(newVariant(variant, { wasmLocation: wasmUrl }))
  const runtime = engine.newRuntime()
  runtime.setMemoryLimit(256 * 1024 * 1024)
  runtime.setMaxStackSize(512 * 1024)
  const deadline = Date.now() + 3000
  runtime.setInterruptHandler(() => Date.now() > deadline)
  const context = runtime.newContext()
  let stdout = '', diagnostics = '', outputBytes = 0
  try {
    const logger = (name: string, error = false) => context.newFunction(name, (...args) => {
      const line = args.map(value => String(context.dump(value))).join(' ') + '\n'
      if (line.length > 65536 || (outputBytes += new TextEncoder().encode(line).length) > 65536) throw new Error('Output limit exceeded')
      if (error) diagnostics += line
      else stdout += line
    })
    const print = logger('print'), error = logger('error', true)
    context.setProp(context.global, 'print', print)
    const console = context.newObject()
    context.setProp(console, 'log', print); context.setProp(console, 'error', error)
    context.setProp(context.global, 'console', console)
    print.dispose(); error.dispose(); console.dispose()
    const input = context.newString(stdin)
    context.setProp(context.global, 'stdin', input); input.dispose()
    const setup = context.evalCode('const __lines = stdin.split(/\\r?\\n/); let __line = 0; function readline() { return __line < __lines.length ? __lines[__line++] : null; }')
    if (setup.error) { setup.error.dispose(); throw new Error('Runtime initialization failed') }
    setup.value.dispose()
    const result = context.evalCode(source, 'main.js')
    if (result.error) {
      const error = context.dump(result.error) as { name?: string; message?: string }
      result.error.dispose()
      return { status: Date.now() > deadline ? 'timeout' as const : error.name === 'SyntaxError' ? 'compile-error' as const : 'runtime-error' as const,
        diagnostics: String(error.message ?? error), stdout, exitCode: 1 }
    }
    result.value.dispose()
    while (runtime.hasPendingJob()) {
      const jobs = runtime.executePendingJobs(100)
      if (jobs.error) {
        const error = context.dump(jobs.error)
        jobs.error.dispose()
        return { status: Date.now() > deadline ? 'timeout' as const : 'runtime-error' as const, diagnostics: String(error?.message ?? error), stdout, exitCode: 1 }
      }
    }
    return { status: 'complete' as const, diagnostics, stdout, exitCode: 0 }
  } finally { context.dispose(); runtime.dispose() }
}
