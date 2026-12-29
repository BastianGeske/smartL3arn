import { DOLLAR_MATH_SOURCE } from './math-notation.mjs'
import { calculate, displayResult } from './calculator.mjs'
export class GenerationError extends Error {}
const reserved = new Set(['pi', 'e', 'sqrt', 'sin', 'cos', 'tan', 'ln', 'log', 'constructor', 'prototype'])
export function substituteParameters(text, parameters, formula = false) {
  function replace(source, math) {
    return source.replace(/(?<!\{)\{([A-Za-z][A-Za-z0-9]*)\}(?!\})/g, (token, name) => {
      if (!Object.hasOwn(parameters, name)) {
        if (math) return token // Preserve TeX groups such as \text{cm} and algebraic variables.
        throw new GenerationError('parameter')
      }
      const value = parameters[name]
      const result = math && value < 0 ? `(${value})` : String(value)
      return math ? `{${result}}` : result
    })
  }
  if (formula) return replace(text, true)
  const math = new RegExp(String.raw`\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\]|` + DOLLAR_MATH_SOURCE, 'g')
  let result = '', start = 0
  for (const match of text.matchAll(math)) {
    result += replace(text.slice(start, match.index), false) + replace(match[0], true)
    start = match.index + match[0].length
  }
  return result + replace(text.slice(start), false)
}
export function normalizeGeneration(value, answer) {
  if (!value || typeof value !== 'object' || !value.parameters || typeof value.parameters !== 'object' || Array.isArray(value.parameters)) throw new GenerationError('parameters')
  const entries = Object.entries(value.parameters)
  if (!entries.length || entries.length > 10) throw new GenerationError('parameters')
  const parameters = Object.create(null), bindings = Object.create(null)
  for (const [name, range] of entries) {
    if (!/^[A-Za-z][A-Za-z0-9]*$/.test(name) || reserved.has(name.toLowerCase()) || !range || !Number.isSafeInteger(range.min) || !Number.isSafeInteger(range.max) || range.min < -1000000 || range.max > 1000000 || range.min > range.max) throw new GenerationError('range')
    parameters[name] = { min: range.min, max: range.max }; bindings[name] = range.min
  }
  const a = value.answer
  if (!a || a.kind !== answer.kind) throw new GenerationError('answer')
  function expression(v) {
    if (typeof v !== 'string' || !v.trim() || v.length > 500) throw new GenerationError('expression')
    calculate(v, 'DEG', bindings, true)
    return v.trim()
  }
  let result
  if (a.kind === 'number') result = { kind: a.kind, expression: expression(a.expression) }
  else if (a.kind === 'fraction') result = { kind: a.kind, numerator: expression(a.numerator), denominator: expression(a.denominator) }
  else if (a.kind === 'quantity') {
    if (!Array.isArray(a.expressions) || a.expressions.length !== answer.pairs.length) throw new GenerationError('pairs')
    result = { kind: a.kind, expressions: a.expressions.map(expression) }
  } else {
    if (typeof a.template !== 'string' || !a.template.trim() || a.template.length > 4000) throw new GenerationError('template')
    substituteParameters(a.template, bindings, true)
    result = { kind: a.kind, template: a.template }
  }
  return { parameters, answer: result }
}
export function generateTask(task, front, seed) {
  const generation = task.generation
  if (!generation) return { task, front, parameters: {} }
  let state = seed >>> 0
  function random() { state = (state + 0x6D2B79F5) >>> 0; let x = state; x = Math.imul(x ^ x >>> 15, x | 1); x ^= x + Math.imul(x ^ x >>> 7, x | 61); return ((x ^ x >>> 14) >>> 0) / 4294967296 }
  for (let attempt = 0; attempt < 40; attempt++) {
    // The second pass uses the validated preview seed as a bounded fallback.
    if (attempt === 20) state = 1
    const parameters = Object.create(null)
    for (const name of Object.keys(generation.parameters).sort()) {
      const { min, max } = generation.parameters[name]
      parameters[name] = min + Math.floor(random() * (max - min + 1))
    }
    try {
      const a = generation.answer
      const number = expression => calculate(expression, 'DEG', parameters)
      const defaultTolerance = expressions => String(Math.max(1e-9, ...expressions.map(expression => Math.abs(number(expression)) * 5e-12)))
      const formatted = expression => displayResult(number(expression)).replace('.', ',')
      let answer
      if (a.kind === 'number') {
        answer = { ...task.answer, value: formatted(a.expression) }
        if (answer.tolerance === undefined && answer.relativeTolerance === undefined && answer.decimals === undefined && answer.significant === undefined) {
          answer.tolerance = defaultTolerance([a.expression])
        }
      }
      else if (a.kind === 'quantity') answer = { ...task.answer, pairs: task.answer.pairs.map((p, i) => ({ ...p, value: formatted(a.expressions[i]) })), tolerance: task.answer.tolerance ?? defaultTolerance(a.expressions) }
      else if (a.kind === 'formula') answer = { ...task.answer, value: substituteParameters(a.template, parameters, true) }
      else {
        let n = number(a.numerator), d = number(a.denominator)
        const integer = value => Math.abs(value - Math.round(value)) <= 4 * Number.EPSILON * Math.max(1, Math.abs(value)) ? Math.round(value) : value
        n = integer(n); d = integer(d)
        if (!Number.isSafeInteger(n) || !Number.isSafeInteger(d) || d === 0) throw new GenerationError('fraction')
        if (task.answer.reduced) {
          let x = Math.abs(n), y = Math.abs(d)
          while (y) { const r = x % y; x = y; y = r }
          n /= x; d /= x
          if (d < 0) { n = -n; d = -d }
        }
        answer = { ...task.answer, numerator: String(n), denominator: String(d) }
      }
      const { generation: ignored, ...base } = task
      return { front: substituteParameters(front, parameters), parameters, task: { ...base, answer, ...(task.explanation !== undefined ? { explanation: substituteParameters(task.explanation, parameters) } : {}), ...(task.solutionSteps ? { solutionSteps: task.solutionSteps.map(s => ({ ...s, value: substituteParameters(s.value, parameters, s.kind === 'math') })) } : {}) } }
    } catch { /* Retry domain errors with the next deterministic draw. */ }
  }
  throw new GenerationError('No valid values after 20 attempts')
}
