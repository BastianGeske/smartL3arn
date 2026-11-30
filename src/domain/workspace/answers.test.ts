import { expect, it } from 'vitest'
import { answerTargets, insertResult } from './answers'
it('inserts a numerical value without changing a quantity unit', () => {
  expect(insertResult({ kind: 'quantity', value: '2', unit: 'kg' }, 'value', '4')).toEqual({ kind: 'quantity', value: '4', unit: 'kg' })
})
it('addresses fraction fields separately', () => {
  const response = { kind: 'fraction' as const, numerator: '1', denominator: '2' }
  expect(answerTargets(response).map(t => t.id)).toEqual(['numerator', 'denominator'])
  expect(insertResult(response, 'denominator', '3')).toEqual({ ...response, denominator: '3' })
})
it('offers only numerical gaps and no choice controls', () => {
  expect(answerTargets({ kind: 'fields', values: {} }, { kind: 'cloze', gaps: [{ id: 'n', kind: 'number', answer: '2' }, { id: 't', kind: 'text', answer: 'word' }] }).map(t => t.id)).toEqual(['n'])
  expect(answerTargets({ kind: 'selection', ids: [] })).toEqual([])
})
