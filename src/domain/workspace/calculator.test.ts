import { describe, expect, it } from 'vitest'
import { calculate, displayResult } from './calculator'
describe('workspace calculator', () => {
  it.each([['2+3*4', 14], ['(2+3)*4', 20], ['-2^2', -4], ['2^-3', .125], ['2^3^2', 512], ['200*15%', 30], ['1,5+2.5', 4], ['sqrt(81)', 9], ['log(100)+ln(e)', 3], ['1e-3*1000', 1]])('evaluates %s', (input, expected) => expect(calculate(input)).toBeCloseTo(expected))
  it('uses the selected angular unit', () => { expect(calculate('sin(90)')).toBeCloseTo(1); expect(calculate('cos(pi)', 'RAD')).toBeCloseTo(-1) })
  it.each(['1/0', 'sqrt(-1)', 'ln(0)', 'tan(90)', '2(3)', 'alert(1)', 'globalThis.x', '2+', '1;2', '1..2', '2**3', '(', '2^10000', '-'.repeat(100) + '1'])('rejects invalid or unsafe expression %s', input => expect(() => calculate(input)).toThrow())
  it('rounds display only', () => { const value = calculate('1/3'); expect(displayResult(value)).toBe('0.333333333333'); expect(calculate(`${value}*3`)).toBe(1) })
})
