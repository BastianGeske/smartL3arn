export type CodingLanguage = 'c' | 'cpp' | 'javascript' | 'typescript' | 'html' | 'css' | 'java'
export interface ConsoleTest { id: string; kind: 'console'; stdin: string; stdout: string; exitCode: number; trimEnd: boolean }
export interface DomTest { id: string; kind: 'exists' | 'text' | 'attribute' | 'style'; selector: string; property?: string; expected?: string }
export interface CodingTask { language: CodingLanguage; files: Record<string, string>; tests: (ConsoleTest | DomTest)[]; question?: string }
export interface CodingTestResult { id: string; passed: boolean; actual: string; expected: string }
export interface CodingRun { fingerprint: string; runtime: string; status: 'complete' | 'compile-error' | 'runtime-error' | 'timeout' | 'cancelled' | 'unavailable'; diagnostics: string; tests: CodingTestResult[] }
export const codingLanguages: CodingLanguage[]
export const codingRuntimeVersion: string
export const codingFiles: string[]
export function normalizeCoding(v: unknown): CodingTask
export function normalizeCodingFiles(v: unknown): Record<string, string>
export function codingFingerprint(task: CodingTask, files: Record<string, string>): string
