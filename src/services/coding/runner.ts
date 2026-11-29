import { codingFingerprint, codingRuntimeVersion, normalizeCoding, normalizeCodingFiles, type CodingTask, type CodingRun, type ConsoleTest } from '../../../shared/coding.mjs'
import { runWeb } from './web'

export const CODING_RUNTIME = codingRuntimeVersion
type ProgramResult = { status: CodingRun['status']; diagnostics: string; stdout: string; exitCode: number }
const librarySources = import.meta.glob(['/node_modules/typescript/lib/lib.es5.d.ts', '/node_modules/typescript/lib/lib.es201[5-9]*.d.ts', '/node_modules/typescript/lib/lib.es2020*.d.ts', '!**/*.full.d.ts'], { query: '?raw', import: 'default' })
let libraries: Promise<Record<string, string>> | undefined
function loadLibraries() {
  return libraries ??= Promise.all(Object.entries(librarySources).map(async ([name, load]) => [name.split('/').at(-1)!, await load() as string]))
    .then(entries => Object.fromEntries(entries))
}
function program(task: CodingTask, files: Record<string, string>, stdin: string, signal: AbortSignal): Promise<ProgramResult> {
  return new Promise(async resolve => {
    let worker: Worker | undefined, timer: ReturnType<typeof setTimeout> | undefined, settled = false
    function finish(value: ProgramResult) {
      if (settled) return
      settled = true; clearTimeout(timer); worker?.terminate(); signal.removeEventListener('abort', cancel); resolve(value)
    }
    const failure = (status: CodingRun['status'], diagnostics = '') => finish({ status, diagnostics, stdout: '', exitCode: 1 })
    const cancel = () => failure('cancelled')
    signal.addEventListener('abort', cancel, { once: true })
    if (signal.aborted) { cancel(); return }
    try {
      const js = ['javascript', 'typescript'].includes(task.language)
      const libs = task.language === 'typescript' ? await loadLibraries() : {}
      if (settled) return
      worker = js ? new Worker(new URL('./javascript.worker.ts', import.meta.url), { type: 'module' })
        : new Worker(new URL('coding-native-worker.js', new URL(import.meta.env.BASE_URL, location.href)))
      timer = setTimeout(() => failure('timeout', 'Compilation exceeded 30 seconds'), 30000)
      worker.onerror = event => failure('unavailable', 'The local runtime could not start: ' + event.message)
      worker.onmessage = ({ data }) => {
        if (data.stage === 'execute') { clearTimeout(timer); timer = setTimeout(() => failure('timeout', 'Execution exceeded 3 seconds'), 3000) }
        if (data.result) finish(data.result)
      }
      worker.postMessage({ language: task.language, files, stdin, source: files[task.language === 'typescript' ? 'main.ts' : 'main.js'],
        typescript: task.language === 'typescript', libraries: libs })
    } catch { failure('unavailable', 'Local runtime unavailable') }
  })
}
export async function runCoding(task: CodingTask, files: Record<string, string>, signal: AbortSignal): Promise<CodingRun> {
  task = normalizeCoding(task); files = normalizeCodingFiles(files)
  if (Object.keys(files).sort().join() !== Object.keys(task.files).sort().join()) throw new Error('Coding files changed')
  const result: CodingRun = { fingerprint: codingFingerprint(task, files), runtime: CODING_RUNTIME, status: 'complete', diagnostics: '', tests: [] }
  if (['html', 'css'].includes(task.language)) return { ...result, ...await runWeb(task, files, signal) }
  const controller = new AbortController()
  const cancel = () => controller.abort()
  signal.addEventListener('abort', cancel, { once: true })
  if (signal.aborted) controller.abort()
  let timedOut = false
  const limit = setTimeout(() => { timedOut = true; cancel() }, 30000)
  try {
    for (const test of task.tests as ConsoleTest[]) {
      const execution = await program(task, files, test.stdin, controller.signal)
      if (execution.status !== 'complete') return { ...result, status: timedOut ? 'timeout' : execution.status, diagnostics: timedOut ? 'Test run exceeded 30 seconds' : execution.diagnostics }
      if (execution.diagnostics) result.diagnostics = (result.diagnostics + '\n' + execution.diagnostics).trim().slice(0, 65536)
      const canonical = (s: string) => { const text = s.replace(/\r\n?/g, '\n'); return test.trimEnd ? text.trimEnd() : text }
      result.tests.push({ id: test.id, passed: canonical(execution.stdout) === canonical(test.stdout) && execution.exitCode === test.exitCode,
        actual: execution.stdout.slice(0, 65536), expected: test.stdout })
    }
    return result
  } finally { clearTimeout(limit); signal.removeEventListener('abort', cancel) }
}
