import { executeJavaScript } from './javascript'
import ts from 'typescript'
self.onmessage = async ({ data }: MessageEvent<{ source: string; stdin: string; typescript: boolean }>) => {
  try {
    let source = data.source
    if (data.typescript) {
      const filename = 'main.ts'
      const options: ts.CompilerOptions = { strict: true, target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.None, noLib: true }
      const declarations = 'declare const console: { log(...values: unknown[]): void; error(...values: unknown[]): void }; declare const stdin: string; declare function print(...values: unknown[]): void; declare function readline(): string | null;\n'
      // A real typecheck uses the bundled standard library, supplied by the host
      // as immutable text rather than a filesystem or network capability.
      const lib = data as typeof data & { libraries: Record<string, string> }
      const files: Record<string, string> = { [filename]: declarations + source, ...lib.libraries }
      const host: ts.CompilerHost = {
        getSourceFile: name => files[name] === undefined ? undefined : ts.createSourceFile(name, files[name], ts.ScriptTarget.ES2020, true),
        getDefaultLibFileName: () => 'lib.es2020.full.d.ts', writeFile: () => {}, getCurrentDirectory: () => '',
        getDirectories: () => [], fileExists: name => name in files, readFile: name => files[name],
        getCanonicalFileName: name => name, useCaseSensitiveFileNames: () => true, getNewLine: () => '\n',
      }
      const program = ts.createProgram([filename, ...Object.keys(lib.libraries)], options, host)
      const errors = ts.getPreEmitDiagnostics(program)
      if (errors.length) {
        self.postMessage({ result: { status: 'compile-error', diagnostics: errors.slice(0, 12).map(d => ts.flattenDiagnosticMessageText(d.messageText, '\n')).join('\n'), stdout: '', exitCode: 1 } })
        return
      }
      source = ts.transpileModule(source, { compilerOptions: options }).outputText
    }
    self.postMessage({ stage: 'execute' })
    self.postMessage({ result: await executeJavaScript(source, data.stdin) })
  } catch (error) { self.postMessage({ result: { status: 'runtime-error', diagnostics: String(error), stdout: '', exitCode: 1 } }) }
}
