import type { CalculationAnswer, TaskDefinition } from './tasks.mjs'
export interface Generation {
  parameters: Record<string, { min: number; max: number }>
  answer: { kind: 'number'; expression: string } | { kind: 'fraction'; numerator: string; denominator: string } | { kind: 'quantity'; expressions: string[] } | { kind: 'formula'; template: string }
}
export class GenerationError extends Error {}
export function normalizeGeneration(value: unknown, answer: CalculationAnswer): Generation
export function substituteParameters(text: string, parameters: Record<string, number>, formula?: boolean): string
export function generateTask(task: Extract<TaskDefinition, { kind: 'calculation' }>, front: string, seed: number): { task: Extract<TaskDefinition, { kind: 'calculation' }>; front: string; parameters: Record<string, number> }
