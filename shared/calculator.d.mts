export type AngleMode = 'DEG' | 'RAD'
export class CalculatorError extends Error {}
export function calculate(source: string, mode?: AngleMode, parameters?: Record<string, number>, validate?: boolean): number
export function displayResult(value: number): string
export function compareFormulas(actual: string, expected: string): 'equivalent' | 'different' | 'unknown'
