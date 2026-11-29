export const codingLanguages = ['c', 'cpp', 'javascript', 'typescript', 'html', 'css', 'java']
export const codingRuntimeVersion = 'coding-1'
export const codingFiles = ['main.c', 'main.cpp', 'main.js', 'main.ts', 'index.html', 'style.css', 'Main.java']
function valid(ok, field) { if (!ok) throw new Error('Invalid coding task · ' + field) }
function text(v, field, limit = 20000) { valid(typeof v === 'string' && v.length <= limit, field); return v }
export function normalizeCoding(v) {
  valid(v && codingLanguages.includes(v.language), 'language')
  const web = ['html', 'css'].includes(v.language)
  const files = normalizeCodingFiles(v.files)
  const entry = codingFiles[codingLanguages.indexOf(v.language)]
  valid(Object.hasOwn(files, entry), 'entry file')
  valid(Object.keys(files).every(name => web ? ['index.html', 'style.css'].includes(name) : name === entry), 'files for language')
  valid(Array.isArray(v.tests) && v.tests.length >= 1 && v.tests.length <= 12, 'tests')
  const seen = new Set()
  const tests = v.tests.map(t => {
    valid(t && typeof t.id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(t.id) && !seen.has(t.id), 'test id')
    seen.add(t.id)
    if (web) {
      valid(['exists', 'text', 'attribute', 'style'].includes(t.kind), 'DOM test')
      const result = { id: t.id, kind: t.kind, selector: text(t.selector, 'selector', 200) }
      valid(result.selector.length > 0, 'selector')
      if (t.kind !== 'exists') result.expected = text(t.expected, 'expected', 4000)
      if (['attribute', 'style'].includes(t.kind)) {
        result.property = text(t.property, 'property', 100)
        valid(/^[a-zA-Z-]+$/.test(result.property), 'property')
      }
      return result
    }
    valid(t.kind === 'console', 'console test')
    valid(Number.isInteger(t.exitCode ?? 0) && (t.exitCode ?? 0) >= 0 && (t.exitCode ?? 0) <= 255, 'exitCode')
    valid(t.trimEnd === undefined || typeof t.trimEnd === 'boolean', 'trimEnd')
    return { id: t.id, kind: 'console', stdin: text(t.stdin ?? '', 'stdin', 4000), stdout: text(t.stdout, 'stdout', 4000),
      exitCode: t.exitCode ?? 0, trimEnd: t.trimEnd ?? false }
  })
  valid(JSON.stringify(tests).length <= 48000, 'total test size')
  return { language: v.language, files, tests, ...(v.question === undefined ? {} : { question: text(v.question, 'question', 4000) }) }
}
export function normalizeCodingFiles(v) {
  valid(v && typeof v === 'object' && !Array.isArray(v), 'files')
  const entries = Object.entries(v)
  valid(entries.length >= 1 && entries.length <= 3 && entries.every(([name]) => codingFiles.includes(name)), 'file names')
  valid(entries.reduce((size, [, source]) => size + text(source, 'source').length, 0) <= 20000, 'total source size')
  return Object.fromEntries(entries)
}
export function codingFingerprint(task, files) { return JSON.stringify([task, files]) }
