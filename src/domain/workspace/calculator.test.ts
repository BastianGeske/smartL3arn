import { compareFormulas } from '../../../shared/calculator.mjs'
import { describe, expect, it } from 'vitest'
import { calculate, displayResult } from './calculator'
describe('workspace calculator', () => {
  it.each([['2+3*4', 14], ['(2+3)*4', 20], ['-2^2', -4], ['2^-3', .125], ['2^3^2', 512], ['200*15%', 30], ['1,5+2.5', 4], ['sqrt(81)', 9], ['log(100)+ln(e)', 3], ['1e-3*1000', 1]])('evaluates %s', (input, expected) => expect(calculate(input)).toBeCloseTo(expected))
  it('uses the selected angular unit', () => { expect(calculate('sin(90)')).toBeCloseTo(1); expect(calculate('cos(pi)', 'RAD')).toBeCloseTo(-1) })
  it.each(['1/0', 'sqrt(-1)', 'ln(0)', 'tan(90)', '2(3)', 'alert(1)', 'globalThis.x', '2+', '1;2', '1..2', '2**3', '(', '2^10000', '-'.repeat(100) + '1'])('rejects invalid or unsafe expression %s', input => expect(() => calculate(input)).toThrow())
  it('rounds display only', () => { const value = calculate('1/3'); expect(displayResult(value)).toBe('0.333333333333'); expect(calculate(`${value}*3`)).toBe(1) })
})

describe('local algebra checks', () => {
  it.each([
    ['x+1', '1+x'], ['x^2', 'x\\cdot x'], ['(x+1)^2', 'x^{2}+2x+1'],
    ['\\left(a+b\\right)(a-b)', 'a^2-b^2'], ['xy', 'y*x'], ['2{,}5x', '2.5*x'],
    ['\\frac{x}{2}', 'x/2'], ['\\frac{1}{\\frac{2}{x}}', 'x/2+x-x+0/x'],
    ['x^{-2}', '1/x^2'], ['0.1+0.2', '0.3'], ['{(-2)}x', '-2x'],
  ])('confirms %s and %s reproducibly', (a, b) => {
    expect(compareFormulas(a, b)).toBe('equivalent')
    expect(compareFormulas(b, a)).toBe('equivalent')
  })
  it.each([['2x', '3x'], ['x', 'X'], ['x^2', 'x'], ['9007199254740993', '9007199254740992'],
    ['x^3-x', '0'], ['-x^2', '(-x)^2']])('finds a counterexample for %s and %s', (a, b) => {
    expect(compareFormulas(a, b)).toBe('different')
  })
  it.each(['\\sin(x)', 'cos(x)', 'f(x)', 'x^2=2', '2^x', 'x^{1.5}', 'x^65', 'x/x', '1/0',
    '\\frac{x}', '\\sqrt{x}', 'x+', 'x'.repeat(501), '('.repeat(65) + 'x' + ')'.repeat(65),
    'globalThis.x', 'alert(1)', '1/2x', '(1234567890123456789012345^64)^64'])('leaves %s open', expression => {
    expect(compareFormulas(expression, '1')).toBe('unknown')
  })
  // Compact fractions are emitted by MathLive's default LaTeX serialization.
  it.each([
    ['\\frac12', '1/2'], ['\\frac1{2}', '1/2'], ['\\frac{1}2', '1/2'],
    ['\\dfrac12', '1/2'], ['\\tfrac12', '1/2'],
    ['\\frac xy', 'x/y'], ['x\\frac12', 'x/2'], ['2\\cdot\\frac12', '1'],
    ['\\pi r^2', 'r^2\\pi'], ['πr²', '\\pi r^2'], ['\\frac{\\pi}{2}', '\\frac\\pi2'],
    ['A=\\pi r^2', 'A=r^2\\pi'], [' A = \\frac12 x ', 'A=x/2'],
  ])('compares serialized %s with %s', (a, b) => {
    expect(compareFormulas(a, b)).toBe('equivalent')
    expect(compareFormulas(b, a)).toBe('equivalent')
  })
  it.each([
    ['x\\cdot2', '2x'], ['3\\cdot4', '12'], ['x\\times2', '2x'],
    ['3\\times4', '12'], ['6\\div2', '3'], ['x\\div2', 'x/2'],
  ])('recognizes operator commands before numbers in %s', (a, b) => {
    expect(compareFormulas(a, b)).toBe('equivalent')
    expect(compareFormulas(b, a)).toBe('equivalent')
  })
  it.each([
    '2\\sqrt{x}', '\\sqrt{2x}', '\\sin(2x)', '2^{2n}',
    '\\frac{\\sqrt{2}}{2}', '2\\pi\\sqrt{\\frac{l}{g}}',
    '2\\cdot\\sqrt{x}', '2\\times\\sqrt{x}', '2\\div\\sqrt{x}',
    '\\sqrt{\\frac{2x}{3}}', '\\frac{\\frac{\\sqrt{x}}{2}}{3}',
    '\\sqrt{x}+1e-3', '\\sin(2x)\\cos(x)',
    '\\frac{1}{2}\\sqrt{x}', '\\sqrt{2}/2*x',
    '2^{2n}x^3', '\\sqrt{x}+2^2*x^3',
  ])('accepts a complete identical compound %s', source => {
    expect(compareFormulas(source, source)).toBe('equivalent')
  })
  it.each([
    '2\\frac12', '2\\frac{1}{2}', '2\\frac{1+1}{4}',
    '\\sqrt{x}+2\\frac12', '\\sin(2x)+', '\\frac{\\sqrt{2}}{0}',
    '\\sqrt{2x}/(x-x)', '\\sqrt{-2}+\\frac12', '\\frac{\\sqrt{2}}',
    '\\sqrt{2}\\cdotfoo', '\\sqrt{2}\\timesfoo', '\\sqrt{2}\\divfoo',
    '\\sqrt{1/(2*x*y-2xy)}', '\\sin(2x, x)', '\\frac{\\sqrt2}{}',
    '\\frac{\\sqrt{-1}}{2}', '\\sqrt{x}+f(x)', '\\sqrt{x}+\\sinx',
    '\\sqrt{x}+\\sin x', '\\sqrt{x}+1 2', '\\sqrt{x}+\\frac123',
    'some(x)', 'fpi(x)', 'arcsine(x)', '\\sqrt{x}+f{x}', '\\sqrt{x}+some{x}', '\\sqrt{x}+some(x)',
    '1/2x', '1/x\\sqrt2', '\\sqrt{2}/2x',
    '2^{2n}^n', '\\frac{a}{b}^{2}^{3}',
  ])('keeps invalid or ambiguous compound %s open', source => {
    expect(compareFormulas(source, source)).toBe('unknown')
  })
  it.each([['x\\cdot2', '3x'], ['3\\times4', '11'], ['6\\div2', '4']])('rejects differing command expression %s', (a, b) => {
    expect(compareFormulas(a, b)).toBe('different')
    expect(compareFormulas(b, a)).toBe('different')
  })
  it.each([
    ['2\\frac{1}{2}', '\\frac52'], ['-2\\frac12', '-5/2'],
    ['2\\frac12', '1'], ['2 \\tfrac12', '5/2'],
    ['\\frac123', '1'], ['\\frac', '1'], ['\\frac1', '1'], ['A=x', 'B=x'], ['A=A+1', 'A=1+A'],
    ['A=x=1', 'A=x'], ['x^2=4', 'x^2=4'],
  ])('leaves ambiguous or unsupported %s open', (a, b) => {
    expect(compareFormulas(a, b)).toBe('unknown')
    expect(compareFormulas(b, a)).toBe('unknown')
  })
  it.each([['\\pi', '3.14'], ['\\pi r^2', '2\\pi r^2'], ['A=x+1', 'A=x+2']])('rejects differing %s', (a, b) => {
    expect(compareFormulas(a, b)).toBe('different')
  })
  it.each([
    ['A=\\pi r^2', '\\pi r^2'], ['V=\\frac43\\pi r^3', '\\frac{4}{3}r^3\\pi'],
    ['A=2\\frac{x}{2}', 'x'], ['2\\frac{x}{2}', 'x'], ['2\\frac1x', '2/x'],
    ['2\\frac{x+1}{2}', 'x+1'], ['2\\frac{1}{x+1}', '2/(x+1)'],
    ['-2\\frac{x}{2}', '-x'], ['2\\frac{\\pi}{2}', '\\pi'],
  ])('compares optional assignment and variable fractions for %s', (a, b) => {
    expect(compareFormulas(a, b)).toBe('equivalent')
    expect(compareFormulas(b, a)).toBe('equivalent')
  })
  it.each(['\\sqrt{x}', 'x_1', 'x_{12}', '2^n', 'x^{n}', '\\sin(x)', '\\ln(x)', '\\sqrt{-x}', ' A=\\sqrt{x} '])('accepts a complete identical %s', source => {
    expect(compareFormulas(source, source)).toBe('equivalent')
  })
  it('accepts an identical unsupported term with an optional assignment', () => {
    expect(compareFormulas('A=\\sqrt{x}', '\\sqrt{x}')).toBe('equivalent')
    expect(compareFormulas('\\sqrt{x}', 'A=\\sqrt{x}')).toBe('equivalent')
  })
  it.each([
    ['\\sqrt2', '\\sqrt{2}'], ['\\sqrt x', '\\sqrt{x}'], ['2^{n}', '2^n'],
    ['x_1', 'x_{1}'], ['\\sin(x)', '\\sin\\left(x\\right)'],
    ['x_{ 1 }', 'x_1'], ['x _ {1}', 'x_{1}'],
    [' 2 ^ { n } + \\sqrt 2 ', '2^n+\\sqrt{2}'],
    ['A=\\sqrt2', '\\sqrt{2}'], ['\\sin ( x )', '\\sin(x)'],
  ])('compares equivalent serialized spellings %s and %s', (a, b) => {
    expect(compareFormulas(a, b)).toBe('equivalent')
    expect(compareFormulas(b, a)).toBe('equivalent')
  })
  it.each([
    ['2\\sqrt2', '2\\sqrt{2}'], ['\\sqrt{2x}', '\\sqrt{ 2x }'],
    ['\\sin(2x)', '\\sin\\left(2x\\right)'],
    ['2\\pi\\sqrt{\\frac{l}{g}}', '2\\pi \\sqrt{ \\frac{l}{g} }'],
    ['A=\\frac{\\sqrt2}{2}', '\\frac{\\sqrt{2}}{2}'],
  ])('compares normalized compound %s and %s', (a, b) => {
    expect(compareFormulas(a, b)).toBe('equivalent')
    expect(compareFormulas(b, a)).toBe('equivalent')
  })
  it.each([
    ['\\sin x', '\\sinx'], ['\\sin x', '\\sin  x'], ['\\sqrt12', '\\sqrt{12}'],
    ['2^n+1 2', '2^{n}+12'], ['2^n+x y', '2^{n}+xy'],
    ['1.2+\\sqrt{2}', '1 . 2+\\sqrt2'],
    ['\\sqrt{-1}', '\\sqrt { -1 }'], ['2^n+', '2^{n} +'],
    ['\\sqrt2/0', '\\sqrt{2} / 0'], ['2^n+2\\frac12', '2^{n}+2\\frac{1}{2}'],
    ['\\sqrt{8}', '2\\sqrt{2}'],
  ])('keeps unsupported or invalid normalized %s open', (a, b) => {
    expect(compareFormulas(a, b)).toBe('unknown')
    expect(compareFormulas(b, a)).toBe('unknown')
  })
  it.each(['', ' ', 'x+', '2^', '\\sqrt{', '\\sqrt{x)', '\\sqrt(-1)', '\\sqrt{-1}', '\\ln(0)',
    '1/0', '2\\frac12', '2\\frac{1+1}{4}', 'A=A+\\sqrt{x}', 'x^2=4', 'x'.repeat(501)])('keeps invalid or ambiguous identical %s open', source => {
    expect(compareFormulas(source, source)).toBe('unknown')
  })
  it.each([['A=\\pi r^2', '2\\pi r^2'], ['x=2', '1']])('finds differences with an optional assignment %s', (a, b) => {
    expect(compareFormulas(a, b)).toBe('different')
    expect(compareFormulas(b, a)).toBe('different')
  })
  it.each([['\\sqrt{x}', '\\sqrt{y}'], ['x_1', 'x_2'], ['2^n', '2^m'], ['\\sin(x)', '\\cos(x)'],
    ['A=x', 'B=x'], ['A=x', 'A'], ['A=A+1', 'A+1']])('keeps unsupported different %s open', (a, b) => {
    expect(compareFormulas(a, b)).toBe('unknown')
  })
})
