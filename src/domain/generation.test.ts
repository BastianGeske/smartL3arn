import { describe, expect, it } from 'vitest'
import { ref } from 'vue'
import { generateTask, normalizeGeneration, substituteParameters } from '../../shared/generation.mjs'
import { normalizeTask, numericEqual } from '../../shared/tasks.mjs'
import { calculate } from './workspace/calculator'
import { createCard } from './importExport'
import { useGeneratedCard } from '../composables/useGeneratedCard'
import type { Card, TaskDefinition } from './types'

const template = { kind: 'calculation', answer: { kind: 'number', value: '0' }, generation: { parameters: { a: { min: -10, max: 10 }, b: { min: 1, max: 20 } }, answer: { kind: 'number', expression: 'a+b' } }, solutionSteps: [{ kind: 'text', value: '{a}+{b}' }] } as const
function normalized() { const task = normalizeTask(template, '{a}+{b}'); if (task.kind !== 'calculation') throw Error(); return task }

describe('parameter generation', () => {
  it('is deterministic, bounded, and leaves templates unchanged', () => {
    const task = normalized(), before = JSON.stringify(task)
    expect(generateTask(task, '{a}+{b}', 42)).toEqual(generateTask(task, '{a}+{b}', 42))
    const results = new Set<string>()
    for (let seed = 0; seed < 100; seed++) {
      const result = generateTask(task, '{a}+{b}', seed)
      expect(result.parameters.a).toBeGreaterThanOrEqual(-10)
      expect(result.parameters.a).toBeLessThanOrEqual(10)
      expect(result.parameters.b).toBeGreaterThanOrEqual(1)
      expect(result.parameters.b).toBeLessThanOrEqual(20)
      if (result.task.answer.kind !== 'number') throw Error()
      expect(numericEqual(result.task.answer.value, String(result.parameters.a! + result.parameters.b!))).toBe(true)
      expect(result.task.generation).toBeUndefined()
      results.add(result.front)
    }
    expect(results.size).toBeGreaterThan(1)
    expect(JSON.stringify(task)).toBe(before)
    expect(normalizeTask(JSON.parse(JSON.stringify(task)), '{a}+{b}')).toEqual(task)
  })
  it('supports functions, parameter names with digits, and rejects code', () => {
    expect(calculate('sqrt(a1)+sin(30)', 'DEG', { a1: 4 })).toBeCloseTo(2.5)
    expect(() => calculate('a.constructor', 'DEG', { a: 2 })).toThrow()
    expect(() => normalizeGeneration({ ...template.generation, answer: { kind: 'number', expression: 'missing+1' } }, template.answer)).toThrow()
    expect(() => normalizeGeneration({ ...template.generation, parameters: { sin: { min: 1, max: 2 } } }, template.answer)).toThrow()
  })
  it('groups negatives and preserves cloze markers', () => {
    expect(substituteParameters('{a}^2 {{a}}', { a: -2 })).toBe('-2^2 {{a}}')
    expect(substituteParameters('\\frac{a}{b}+\\text{cm}', { a: 12, b: -3 }, true)).toBe('\\frac{12}{(-3)}+\\text{cm}')
    expect(substituteParameters('Rechne \\(\\frac{a}{b}\\)', { a: 12, b: 3 })).toBe('Rechne \\(\\frac{12}{3}\\)')
  })
  it('supports all answer formats and exact override of default tolerance', () => {
    const parameters = { a: { min: 2, max: 2 } }
    const definitions: TaskDefinition[] = [
      { kind: 'calculation', answer: { kind: 'fraction', numerator: '0', denominator: '1', reduced: true }, generation: { parameters, answer: { kind: 'fraction', numerator: 'a', denominator: '-4' } } },
      { kind: 'calculation', answer: { kind: 'quantity', pairs: [{ value: '0', unit: 'm' }] }, generation: { parameters, answer: { kind: 'quantity', expressions: ['a/1000'] } } },
      { kind: 'calculation', answer: { kind: 'formula', value: 'x' }, generation: { parameters, answer: { kind: 'formula', template: '{a}x' } } },
    ]
    const answers = definitions.map(d => { const task = normalizeTask(d, '{a}'); if (task.kind !== 'calculation') throw Error(); return generateTask(task, '{a}', 0).task.answer })
    expect(answers[0]).toMatchObject({ numerator: '-1', denominator: '2' })
    expect(answers[1]).toMatchObject({ pairs: [{ value: '0,002', unit: 'm' }], tolerance: '1e-9' })
    expect(answers[2]).toMatchObject({ value: '{2}x' })
    expect(normalizeTask({ ...template, answer: { kind: 'number', value: '0', tolerance: '0' } }, '').kind).toBe('calculation')
  })
  it('retries domain errors and bounds permanently invalid generation', () => {
    const task = normalized()
    task.generation!.answer = { kind: 'number', expression: '1/(a-a)' }
    expect(() => generateTask(task, '', 0)).toThrow('20 attempts')
    task.generation!.answer = { kind: 'number', expression: '1/a' }
    expect(generateTask(task, '', 1)).toBeDefined()
    task.generation!.answer = { kind: 'number', expression: '1.234' }
    const result = generateTask(task, '', 1)
    expect(result.task.answer).toMatchObject({ value: '1,234' })
  })
  it('keeps an attempt stable and never mutates its library card', () => {
    const card = createCard('{a}+{b}', '', normalized())
    const source = ref<Card | undefined>(card), attempt = ref(0)
    const generated = useGeneratedCard(source, () => attempt.value)
    const first = generated.currentCard.value
    expect(first?.front).not.toContain('{a}')
    expect(generated.currentCard.value).toBe(first)
    attempt.value++
    expect(generated.currentCard.value).not.toBe(first)
    expect(source.value?.front).toBe('{a}+{b}')
    expect(source.value?.task?.kind === 'calculation' && source.value.task.generation).toBeTruthy()
  })
})

it('accepts unrounded large results within the generated rounding bound and preserves explicit tolerance', () => {
  const definition = { kind: 'calculation', answer: { kind: 'number', value: '0' }, generation: { parameters: { a: { min: 999999, max: 999999 } }, answer: { kind: 'number', expression: 'a^3/7' } } } as const
  const task = normalizeTask(definition, '{a}')
  if (task.kind !== 'calculation') throw Error()
  const generated = generateTask(task, '{a}', 99).task.answer
  if (generated.kind !== 'number') throw Error()
  expect(numericEqual(String(999999 ** 3 / 7), generated.value, generated.tolerance)).toBe(true)
  const exact = normalizeTask({ ...definition, answer: { ...definition.answer, tolerance: '0' } }, '{a}')
  if (exact.kind !== 'calculation') throw Error()
  expect(generateTask(exact, '{a}', 99).task.answer).toHaveProperty('tolerance', '0')
})

it.each([{ decimals: 0 }, { significant: 3 }, { relativeTolerance: '0.01' }])('keeps %o instead of adding automatic tolerance', rule => {
  const task = normalizeTask({ ...template, answer: { ...template.answer, ...rule } }, '')
  if (task.kind !== 'calculation') throw Error()
  for (let seed = 0; seed < 32; seed++) {
    const { answer } = generateTask(task, '', seed).task
    expect(answer).toMatchObject(rule)
    expect(answer).not.toHaveProperty('tolerance')
  }
})
