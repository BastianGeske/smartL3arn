import type { CodingRun, CodingTask } from '../../../shared/coding.mjs'
import controller from '../../../build/coding-preview.js?raw'

export function createPreview() {
  const frame = document.createElement('iframe')
  frame.sandbox.add('allow-scripts')
  frame.referrerPolicy = 'no-referrer'
  frame.title = 'HTML / CSS'
  // srcdoc works with Electron file URLs too. Only this exact trusted
  // controller is allowed by the hash in the parent's CSP.
  frame.srcdoc = `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-src 'none'; script-src 'sha256-${__CODING_PREVIEW_HASH__}'"><title>HTML / CSS</title><body><script>${controller.replace(/\r\n?/g, '\n')}</script></body>`
  return frame
}
export function renderPreview(frame: HTMLIFrameElement, task: CodingTask, files: Record<string, string>, signal: AbortSignal): Promise<Pick<CodingRun, 'status' | 'tests' | 'diagnostics'>> {
  return new Promise(resolve => {
    let settled = false
    const timer = setTimeout(() => finish('timeout'), 3000)
    function finish(status: CodingRun['status'], tests: CodingRun['tests'] = []) {
      if (settled) return
      settled = true; clearTimeout(timer); window.removeEventListener('message', receive); signal.removeEventListener('abort', cancel)
      resolve({ status, tests, diagnostics: status === 'complete' ? '' : 'Preview stopped or unavailable' })
    }
    function receive(event: MessageEvent) {
      if (event.source !== frame.contentWindow) return
      if (event.data?.type === 'coding-preview-ready') frame.contentWindow?.postMessage({ type: 'coding-preview',
        html: files['index.html'] ?? '<main></main>', css: files['style.css'] ?? '', tests: task.tests.map(test => ({ ...test })) }, '*')
      if (event.data?.type === 'coding-preview-result') finish('complete', event.data.tests)
    }
    const cancel = () => finish('cancelled')
    window.addEventListener('message', receive); signal.addEventListener('abort', cancel, { once: true })
    if (signal.aborted) cancel()
  })
}
export async function runWeb(task: CodingTask, files: Record<string, string>, signal: AbortSignal) {
  const frame = createPreview()
  frame.style.cssText = 'position:fixed;left:-10000px;width:800px;height:600px;border:0'
  const run = renderPreview(frame, task, files, signal)
  document.body.append(frame)
  try { return await run } finally { frame.remove() }
}
