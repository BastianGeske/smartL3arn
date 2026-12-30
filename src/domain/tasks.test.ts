import { describe, expect, it } from 'vitest'
import { createCard, deckToCsv, deckToAnkiText, parseCards } from './importExport'
import { evaluateResponse, fieldValue, initialResponse, responseError, responseText, taskQuestion, calculationAiError, workingText, taskReferenceAnswer } from './tasks'
import { fractionValue, normalizeTask, numericEqual, numberEqual, parseNumeric, taskSolution } from '../../shared/tasks.mjs'
import { normalizeAppData } from '../../shared/data-validation.mjs'
import { importJsonFile } from '../services/importer'
import type { StudyResponse, TaskDefinition } from './types'

const options = [{ id: 'a', text: 'Berlin' }, { id: 'b', text: 'Paris' }, { id: 'c', text: 'Rom' }]
const examples: { front: string; task: TaskDefinition; response: StudyResponse }[] = [
  { front: 'Hauptstadt?', task: { kind: 'short_text' }, response: { kind: 'text', value: 'Berlin' } },
  { front: 'Erkläre.', task: { kind: 'long_text' }, response: { kind: 'text', value: 'Berlin' } },
  { front: '2 + 2?', task: { kind: 'calculation', answer: { kind: 'number', value: '4' } }, response: { kind: 'text', value: '4,000' } },
  { front: 'Round', task: { kind: 'calculation', answer: { kind: 'number', value: '1/3', decimals: 2 } }, response: { kind: 'text', value: '0,3333' } },
  { front: 'Significant', task: { kind: 'calculation', answer: { kind: 'number', value: '1.23456e-6', significant: 3 } }, response: { kind: 'text', value: '1,23e-6' } },
  { front: 'Relative', task: { kind: 'calculation', answer: { kind: 'number', value: '1000', relativeTolerance: '0.01' } }, response: { kind: 'text', value: '1010' } },
  { front: 'Absolute', task: { kind: 'calculation', answer: { kind: 'number', value: '10', tolerance: '1' } }, response: { kind: 'text', value: '11' } },
  { front: '1 ÷ 2?', task: { kind: 'calculation', answer: { kind: 'fraction', numerator: '1', denominator: '2' } }, response: { kind: 'text', value: '0,5' } },
  { front: 'Länge?', task: { kind: 'calculation', answer: { kind: 'quantity', pairs: [{ value: '5', unit: 'm' }, { value: '500', unit: 'cm' }] } }, response: { kind: 'quantity', value: '500', unit: 'cm' } },
  { front: 'Formel?', task: { kind: 'calculation', answer: { kind: 'formula', value: 'x^2' } }, response: { kind: 'text', value: 'x\\cdot x' } },
  { front: 'Hauptstadt?', task: { kind: 'single_choice', options, correctIds: ['a'] }, response: { kind: 'selection', ids: ['a'] } },
  { front: 'Wähle.', task: { kind: 'multiple_choice', options, correctIds: ['a', 'c'] }, response: { kind: 'selection', ids: ['c', 'a'] } },
  { front: 'Richtig?', task: { kind: 'true_false', correct: false }, response: { kind: 'boolean', value: false } },
  { front: '{{city}}: 2 + 2 = {{n}}', task: { kind: 'cloze', gaps: [{ id: 'city', kind: 'text', answer: 'Berlin', alternatives: ['BERLIN'] }, { id: 'n', kind: 'number', answer: '4' }] }, response: { kind: 'fields', values: { city: 'berlin', n: '4.0' } } },
  { front: 'Ordne zu.', task: { kind: 'matching', pairs: [{ id: 'de', left: 'Deutschland', right: 'Berlin' }, { id: 'fr', left: 'Frankreich', right: 'Paris' }] }, response: { kind: 'fields', values: { fr: 'fr', de: 'de' } } },
  { front: 'Sortiere.', task: { kind: 'ordering', items: [{ id: 'large', text: '3' }, { id: 'small', text: '1' }], correctOrder: ['small', 'large'] }, response: { kind: 'order', ids: ['small', 'large'] } },
]
describe('typed tasks', () => {
  it.each(examples)('preserves $task.kind, its solution and learning data through JSON', async ({ front, task, response }) => {
    const original = { ...createCard(front, 'Berlin', task), stability: 12, difficulty: 3, interval: 12, lastReview: '2026-10-01' }
    const data = normalizeAppData({ decks: [{ id: 'deck', name: 'Tasks', cards: [original], cardStats: { [original.id]: { reviews: 8, again: 1, hard: 0 } } }] }, '2026-10-13')
    const [restored] = await importJsonFile(new File([JSON.stringify(data)], 'tasks.json'))
    expect(restored!.cards[0]).toEqual(original)
    expect(restored!.cardStats?.[original.id]?.reviews).toBe(8)
    expect(evaluateResponse(restored!.cards[0]!, response)?.verdict ?? 'self').toBe(['short_text', 'long_text'].includes(task.kind) ? 'self' : 'correct')
  })
  it('keeps legacy cards untyped and does not turn numeric answers into text similarity', () => {
    const legacy = createCard('Zahl?', '-42')
    expect(normalizeAppData({ decks: [{ name: 'Old', cards: [legacy] }] }, '2026-10-13').decks[0]!.cards[0]!.task).toBeUndefined()
    expect(evaluateResponse(legacy, { kind: 'text', value: '42' })).toBeNull()
  })
  it('grades selection IDs rather than their shuffled positions', () => {
    const card = createCard('Wähle.', 'Berlin', { kind: 'multiple_choice', options: [...options].reverse(), correctIds: ['a', 'c'] })
    expect(evaluateResponse(card, { kind: 'selection', ids: ['c', 'a'] })!.verdict).toBe('correct')
    expect(evaluateResponse(card, { kind: 'selection', ids: ['a', 'b', 'c'] })!.verdict).not.toBe('correct')
    expect(evaluateResponse(card, { kind: 'selection', ids: ['a'] })!.parts!.some(p => !p.correct)).toBe(true)
  })
  it('shows missing or wrong blanks and mappings as individual parts', () => {
    const example = examples.find(e => e.task.kind === 'cloze')!
    const evaluation = evaluateResponse(createCard(example.front, 'Reference', example.task), { kind: 'fields', values: { city: 'Berlin' } })!
    expect(evaluation.verdict).toBe('partially_correct')
    expect(evaluation.parts).toMatchObject([{ correct: true }, { label: 'n', actual: '', correct: false }])
  })
  it.each(['toString', 'valueOf'])('reads only own string answers for gap %s', id => {
    const card = createCard(`{{${id}}}`, '', { kind: 'cloze', gaps: [{ id, kind: 'text', answer: 'Berlin' }] })
    for (const values of [{}, Object.create({ [id]: 'Berlin' })]) {
      const response: StudyResponse = { kind: 'fields', values }
      expect(evaluateResponse(card, response)).toMatchObject({ verdict: 'incorrect', parts: [{ actual: '', correct: false }] })
      expect(responseText(response, card.task)).toBe(`${id}: —`)
    }
    const response: StudyResponse = { kind: 'fields', values: { [id]: 'Berlin' } }
    expect(evaluateResponse(card, response)?.verdict).toBe('correct')
    expect(responseText(response, card.task)).toBe(`${id}: Berlin`)
    expect(fieldValue({ [id]: () => 'Berlin' }, id)).toBe('')
  })
  it('ignores inherited numeric gap and matching answers', () => {
    const numeric = createCard('{{valueOf}}', '', { kind: 'cloze', gaps: [{ id: 'valueOf', kind: 'number', answer: '4' }] })
    expect(evaluateResponse(numeric, { kind: 'fields', values: Object.create({ valueOf: '4' }) })?.verdict).toBe('incorrect')
    expect(evaluateResponse(numeric, { kind: 'fields', values: { valueOf: '4,0' } })?.verdict).toBe('correct')
    const card = createCard('Ordne zu.', '', { kind: 'matching', pairs: [{ id: 'toString', left: 'X', right: 'A' }, { id: 'valueOf', left: 'Y', right: 'B' }] })
    const values = { toString: 'toString', valueOf: 'valueOf' }
    const inherited: StudyResponse = { kind: 'fields', values: Object.create(values) }
    expect(evaluateResponse(card, inherited)?.verdict).toBe('incorrect')
    expect(responseText(inherited, card.task)).toBe('X → —\nY → —')
    expect(evaluateResponse(card, { kind: 'fields', values })?.verdict).toBe('correct')
    expect(responseText({ kind: 'fields', values }, card.task)).toBe('X → A\nY → B')
  })
  it('does not accept incorrect units or infer undeclared conversions', () => {
    const example = examples.find(e => e.task.kind === 'calculation' && e.task.answer.kind === 'quantity')!
    const card = createCard(example.front, 'Reference', example.task)
    expect(evaluateResponse(card, { kind: 'quantity', value: '500', unit: 'm' })!.verdict).toBe('incorrect')
    expect(evaluateResponse(card, { kind: 'quantity', value: '5000', unit: 'mm' })!.verdict).toBe('incorrect')
  })
  it('keeps fractions and large decimals exact, with explicit absolute tolerance', () => {
    expect(numericEqual('9007199254740993', '9007199254740992')).toBe(false)
    expect(numericEqual('1/3', '2/6')).toBe(true)
    expect(numericEqual('−1/2', '-0,5')).toBe(true)
    expect(numericEqual('1/3', '0.333')).toBe(false)
    expect(numericEqual('0.333', '1/3', '0.001')).toBe(true)
    expect(numericEqual('3.15', '3.14', '0.01')).toBe(true)
    expect(numericEqual('3.15001', '3.14', '0.01')).toBe(false)
    expect(numericEqual('1e-3', '0,001')).toBe(true)
  })
  it.each([
    ['1.000', '1'], ['3.141', '3,141'], ['1 000', '1000'], ['1\u00a0000', '1000'], ['1\u202f000,5', '1000.5'], ['1.234.567,89', '1234567.89'], ['-1.000,5', '-1000.5'],
    ['0.333', '0,333'], ['0.001', '1e-3'], ['3.14', '3,14'],
    ['50%', '1/2'], ['-12,5%', '-1/8'], ['1 1/2', '1.5'], ['-1 1/2', '-1.5'],
    ['3·10^2', '300'], ['2,5·10^-3', '0.0025'], ['1/2%', '0.005'],
  ])('parses %s exactly as %s', (input, expected) => {
    expect(numericEqual(input, expected)).toBe(true)
    const task = { kind: 'calculation', answer: { kind: 'number', value: input } } as const
    expect(normalizeTask(task, 'Zahl?')).toEqual(task)
    expect(responseError(task, { kind: 'text', value: input })).toBeNull()
    expect(evaluateResponse(createCard('Zahl?', '', task), { kind: 'text', value: expected })!.verdict).toBe('correct')
  })
  it.each(['1.00,5', '1.234.56', '1 1/0', '3·10^9999', '50%%', '1·10^', '1.000,'])('rejects malformed numeric input %s', input => {
    expect(parseNumeric(input)).toBeNull()
  })
  it('applies exact tolerance to extended notation', () => {
    expect(numericEqual('50%', '0.501', '0.001')).toBe(true)
    expect(numericEqual('50%', '0.5011', '0.001')).toBe(false)
  })
  it('supports gap tolerances and requires reduced fraction syntax when configured', () => {
    const gap = { kind: 'cloze', gaps: [{ id: 'n', kind: 'number', answer: '1', tolerance: '0,01' }] } as const
    expect(evaluateResponse(createCard('{{n}}', '', normalizeTask(gap, '{{n}}')), { kind: 'fields', values: { n: '1,01' } })!.verdict).toBe('correct')
    const card = createCard('Bruch?', '', { kind: 'calculation', answer: { kind: 'fraction', numerator: '1', denominator: '2', reduced: true } })
    for (const value of ['2/4', '0,5', '50%', '-1/-2']) expect(evaluateResponse(card, { kind: 'text', value })!.verdict).toBe('incorrect')
    expect(evaluateResponse(card, { kind: 'text', value: '1/2' })!.verdict).toBe('correct')
  })
  it('rejects invalid arithmetic inputs and bounds exponents without evaluating code', () => {
    expect(fractionValue('1', '0')).toBeNull()
    expect(parseNumeric('1e9999')).toBeNull()
    expect(parseNumeric('1 + 1')).toBeNull()
    expect(parseNumeric('alert(1)')).toBeNull()
    const task: TaskDefinition = { kind: 'calculation', answer: { kind: 'fraction', numerator: '1', denominator: '2' } }
    expect(responseError(task, { kind: 'fraction', numerator: '1', denominator: '0' })).toBe('task.invalidMath')
    expect(responseError(task, { kind: 'text', value: '0,5' })).toBeNull()
  })
  it.each([
    { kind: 'unknown' },
    { kind: 'single_choice', options, correctIds: ['missing'] },
    { kind: 'multiple_choice', options, correctIds: ['a', 'a'] },
    { kind: 'ordering', items: options, correctOrder: ['a', 'b'] },
    { kind: 'calculation', answer: { kind: 'fraction', numerator: '1', denominator: '0' } },
    { kind: 'calculation', answer: { kind: 'number', value: '2', tolerance: '-1' } },
    { kind: 'cloze', gaps: [{ id: '__proto__', kind: 'text', answer: 'x' }] },
  ])('rejects malformed imported configurations: $kind', task => expect(() => normalizeTask(task, '{{gap1}}')).toThrow())
  it('requires every gap placeholder to have a configured answer', () => {
    expect(() => normalizeTask({ kind: 'cloze', gaps: [{ id: 'gap1', kind: 'text', answer: 'x' }] }, '{{gap2}}')).toThrow()
  })
  it.each(['A', ' A ', 'Ａ'])('rejects duplicate normalized labels %s in ordering and matching', duplicate => {
    const ordering = { kind: 'ordering', items: [{ id: 'a', text: 'A' }, { id: 'b', text: duplicate }], correctOrder: ['a', 'b'] }
    const matching = { kind: 'matching', pairs: [{ id: 'a', left: 'A', right: 'X' }, { id: 'b', left: duplicate, right: 'Y' }] }
    for (const task of [ordering, matching]) {
      expect(() => normalizeTask(task, 'Frage')).toThrow('Invalid task: invalid')
      expect(() => normalizeAppData({ decks: [{ name: 'Import', cards: [{ front: 'Frage', back: 'Antwort', task }] }] }, '2026-10-14')).toThrow()
    }
  })
  it.each([undefined, { kind: 'short_text' as const }, { kind: 'long_text' as const }, { kind: 'true_false' as const, correct: true }])('preserves literal placeholders outside cloze in questions and exports', task => {
    const front = 'Was zeigt `{{count}}` in Vue?'
    const card = createCard(front, 'Zähler', task)
    const deck = { id: 'deck', name: 'Text', cards: [card] }
    expect(taskQuestion(card)).toContain(front)
    expect(parseCards(deckToCsv(deck))[0]!.front).toContain(front)
    expect(deckToAnkiText(deck)).toContain(front)
  })
  it('replaces genuine cloze placeholders in exported questions', () => {
    const card = createCard('2 + 2 = {{n}}', '', { kind: 'cloze', gaps: [{ id: 'n', kind: 'number', answer: '4' }] })
    const deck = { id: 'deck', name: 'Lücken', cards: [card] }
    expect(taskQuestion(card)).toBe('2 + 2 = ___')
    expect(parseCards(deckToCsv(deck))[0]!.front).toBe('2 + 2 = ___')
    expect(deckToAnkiText(deck)).toContain('2 + 2 = ___')
  })
  it('exports question options and readable solutions as text, preserving JSON as the full format', () => {
    const card = createCard('Hauptstadt?', 'Unused', { kind: 'single_choice', options, correctIds: ['a'] })
    const parsed = parseCards(deckToCsv({ id: 'deck', name: 'Test', cards: [card] }))
    expect(parsed[0]!.front).toContain('Paris')
    expect(parsed[0]!.back).toBe('Berlin')
    expect(card.task!.kind).toBe('single_choice')
  })
  it('initializes one permutation containing every ordering ID once', () => {
    const task = examples.find(e => e.task.kind === 'ordering')!.task
    const response = initialResponse(task)
    expect(response.kind).toBe('order')
    if (response.kind === 'order') expect([...response.ids].sort()).toEqual(['large', 'small'])
    expect(responseText(examples[8]!.response, examples[8]!.task)).toBeTruthy()
  })
})

 it.each([
  ['−x', 'x', 'incorrect'], ['−x', '-x', 'correct'], ['x', '-x', 'incorrect'],
  ['a/b', 'a b', 'incorrect'], ['?', '!', 'incorrect'], ['?', '?', 'correct'], ['/', '_', 'incorrect'],
  ['x/y', 'x / y', 'correct'], ['x/y', 'x*y', 'incorrect'], ['a b/c', 'ab / c', 'incorrect'],
  ['?', '  ?  ', 'correct'], ['Berlin', 'BERLIN!', 'correct'],
  ['Jean-Luc Picard', 'Jean-Luc Picard.', 'correct'],
  ['Paris (France)', 'Paris, France.', 'correct'],
  ['Paris (France)', 'Paris, Texas.', 'incorrect'],
  ['f(x)', 'f ( x )', 'correct'], ['f(x)', 'f x', 'incorrect'],
  ['x/y', 'x-y', 'incorrect'],
 ])('compares text blank %s with %s as %s', (answer, actual, verdict) => {
  const card = createCard('{{gap}}', '', { kind: 'cloze', gaps: [{ id: 'gap', kind: 'text', answer }] })
  expect(evaluateResponse(card, { kind: 'fields', values: { gap: actual } })?.verdict).toBe(verdict)
 })
 it('compares each cloze alternative using its own notation', () => {
  const card = createCard('{{gap}}', '', { kind: 'cloze', gaps: [
    { id: 'gap', kind: 'text', answer: 'x/y', alternatives: ['Ratio (quotient)'] },
  ] })
  expect(evaluateResponse(card, { kind: 'fields', values: { gap: 'Ratio, quotient.' } })?.verdict).toBe('correct')
  expect(evaluateResponse(card, { kind: 'fields', values: { gap: 'x y' } })?.verdict).toBe('incorrect')
 })
 it('counts serialized formula and combined working lengths at the AI boundary', () => {
  const task: TaskDefinition = { kind: 'calculation', answer: { kind: 'formula', value: 'x'.repeat(3996) } }
  expect(taskReferenceAnswer({ front: '', back: '', task })).toHaveLength(4000)
  expect(calculationAiError(task)).toBeNull()
  task.answer = { kind: 'formula', value: 'x'.repeat(3997) }
  expect(calculationAiError(task)).toBe('task.aiReferenceTooLong')
  task.answer = { kind: 'number', value: '4' }
  task.solutionSteps = [{ kind: 'math', value: 'x'.repeat(3994) }, { kind: 'text', value: 'y' }]
  expect(workingText(task.solutionSteps)).toHaveLength(4000)
  expect(calculationAiError(task)).toBeNull()
  task.solutionSteps[1]!.value = 'yy'
  expect(calculationAiError(task)).toBe('task.aiReferenceWorkingTooLong')
 })

it('keeps statistics when repairing duplicate imported card IDs', () => {
  const deck = normalizeAppData({ decks: [{ name: 'D', cards: [{ id: 'same', front: 'Q', back: 'A' }, { id: 'same', front: 'Q2', back: 'A2' }], cardStats: { same: { reviews: 7, again: 1, hard: 2 } } }] }, '2026-12-11').decks[0]!
  expect(deck.cards[0]!.id).not.toBe(deck.cards[1]!.id)
  for (const card of deck.cards) expect(deck.cardStats?.[card.id]?.reviews).toBe(7)
})

describe('number rules', () => {
  it.each([
    ['3.14159', { decimals: 2 }, '3.14', '3,14499', '3.145'],
    ['-1.235', { decimals: 2 }, '-1.24', '-1.24', '-1.23499'],
    ['-1/2', { decimals: 0 }, '-1', '-1', '0'],
    ['1/3', { decimals: 2 }, '0.33', '0.33', '0.34'],
    ['1.23456e-6', { significant: 3 }, '0.00000123', '1,23e-6', '1.24e-6'],
    ['9.995', { significant: 3 }, '10.0', '10', '9.99'],
    ['999.5', { significant: 3 }, '1000', '1001', '999'],
    ['0', { significant: 2 }, '0', '-0', '1e-1000'],
    ['9007199254740993.5', { decimals: 0 }, '9007199254740994', '9007199254740994', '9007199254740993'],
  ] as const)('rounds both sides for %s', (value, rule, display, match, mismatch) => {
    const answer = { kind: 'number', value, ...rule } as const
    expect(numberEqual(match, answer)).toBe(true)
    expect(numberEqual(mismatch, answer)).toBe(false)
    expect(numberEqual('invalid', answer)).toBe(false)
    expect(taskSolution({ kind: 'calculation', answer }, '')).toBe(display)
  })
  it('uses inclusive relative bounds even for negative, tiny and zero targets', () => {
    const answer = { kind: 'number', value: '-1.2e-6', relativeTolerance: '0.01' } as const
    for (const n of ['-1.212e-6', '-1.188e-6']) expect(numberEqual(n, answer)).toBe(true)
    for (const n of ['-1.21201e-6', '-1.18799e-6']) expect(numberEqual(n, answer)).toBe(false)
    expect(numberEqual('1e-1000', { ...answer, value: '0' })).toBe(false)
    expect(numberEqual('0', { ...answer, value: '0' })).toBe(true)
  })
  it.each([{ decimals: -1 }, { decimals: 16 }, { decimals: 1.5 }, { significant: 0 }, { significant: 16 },
    { relativeTolerance: '-1' }, { relativeTolerance: 'bad' }, { decimals: 0, tolerance: '0' },
    { significant: 3, decimals: 2 }, { tolerance: '1', relativeTolerance: '0.1' }])('rejects invalid rules %o', rule => {
    expect(() => normalizeTask({ kind: 'calculation', answer: { kind: 'number', value: '2', ...rule } }, '')).toThrow()
  })
})

describe('percent gaps and derivatives', () => {
  const task = { kind: 'cloze' as const, gaps: [{ id: 'p', kind: 'number' as const, answer: '25' }] }
  const verdict = (card: { front?: string; question?: string }, value: string) =>
    evaluateResponse({ ...card, task }, { kind: 'fields', values: { p: value } })?.verdict

  it('accepts a repeated percent sign only when the question already prints it', () => {
    for (const value of ['25', '25%', '25 %']) expect(verdict({ question: 'Anstieg um {{p}} %' }, value)).toBe('correct')
    expect(verdict({ front: 'Anstieg um \\({{p}}\\,\\%\\)' }, '25%')).toBe('correct')
    expect(verdict({ front: 'Anteil: {{p}}' }, '25%')).toBe('incorrect')
  })

  it('leaves differently written derivatives to self-assessment', () => {
    const card = { task: { kind: 'calculation' as const, answer: { kind: 'formula' as const, value: '\\frac{dy}{dx}' } } }
    const check = (value: string) => evaluateResponse(card, { kind: 'text', value })
    expect(check('\\frac{y}{x}')).toBeNull()
    expect(check('\\frac{dy}{dx}')?.verdict).toBe('correct')
    const formula = (expected: string, value: string) => evaluateResponse(
      { task: { kind: 'calculation', answer: { kind: 'formula', value: expected } } }, { kind: 'text', value })
    expect(formula('\\frac{d(x^{2})}{dx}', 'x')).toBeNull()
    expect(formula('\\frac{d^2y}{dx^2}', '\\frac{y}{x}')).toBeNull()
    expect(formula('\\frac{x}{2}', '0.5x')?.verdict).toBe('correct')
  })
})
