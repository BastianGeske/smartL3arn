import type { WorkingStep, AnswerEvaluation } from '../types'
import type { AngleMode } from './calculator'
export interface WorkspaceContext { owner: string; task: string; attempt: string }
export interface Stroke { points: [number, number][]; color: string; width: number }
export interface Calculation { expression: string; value: number; mode: AngleMode }
export interface WorkspaceDocument {
  context: WorkspaceContext
  notes: WorkingStep[]
  strokes: Stroke[]
  history: Calculation[]
  expression: string
  angle: AngleMode
  working: WorkingStep[]
  feedback?: AnswerEvaluation
}
export interface AnswerInsertionTarget { id: string; label: string; current: string }
export function workspaceKey(context: WorkspaceContext): string { return JSON.stringify([context.owner, context.task]) }
export function emptyWorkspace(context: WorkspaceContext): WorkspaceDocument {
  return { context: { ...context }, notes: [], strokes: [], history: [], expression: '', angle: 'DEG', working: [] }
}
