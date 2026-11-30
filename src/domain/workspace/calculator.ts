export type AngleMode = 'DEG' | 'RAD'
export class CalculatorError extends Error {}

/** Small arithmetic grammar: no JavaScript evaluation, identifiers or property access. */
export function calculate(source: string, mode: AngleMode = 'DEG'): number {
  const input = source.replace(/,/g, '.').replace(/×/g, '*').replace(/[÷]/g, '/').replace(/−/g, '-').replace(/π/g, 'pi')
  if (input.length > 500) throw new CalculatorError('expression')
  const tokens = input.match(/(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?|[a-z]+|[^\s]/gi) ?? []
  let i = 0, depth = 0
  function finite(n: number): number { if (!Number.isFinite(n)) throw new CalculatorError('domain'); return n }
  function atom(): number {
    if (++depth > 64) throw new CalculatorError('expression')
    const token = tokens[i++]?.toLowerCase()
    let n: number
    if (token === '(') { n = sum(); if (tokens[i++] !== ')') throw new CalculatorError('expression') }
    else if (token === 'pi') n = Math.PI
    else if (token === 'e') n = Math.E
    else if (token && /^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(token)) n = Number(token)
    else if (token && ['sqrt', 'sin', 'cos', 'tan', 'ln', 'log'].includes(token)) {
      if (tokens[i++] !== '(') throw new CalculatorError('expression')
      const value = sum()
      if (tokens[i++] !== ')') throw new CalculatorError('expression')
      const angle = mode === 'DEG' ? value * Math.PI / 180 : value
      if (token === 'tan' && Math.abs(Math.cos(angle)) < 1e-14) throw new CalculatorError('domain')
      n = token === 'sqrt' ? Math.sqrt(value) : token === 'ln' ? Math.log(value) : token === 'log' ? Math.log10(value)
        : token === 'sin' ? Math.sin(angle) : token === 'cos' ? Math.cos(angle) : Math.tan(angle)
    } else throw new CalculatorError('expression')
    depth--; return finite(n)
  }
  function power(): number {
    let n = atom()
    while (tokens[i] === '%') { i++; n /= 100 }
    if (tokens[i] === '^') { i++; n = finite(n ** unary()) }
    return n
  }
  function unary(): number {
    if (tokens[i] === '+' || tokens[i] === '-') {
      const negative = tokens[i++] === '-'
      if (++depth > 64) throw new CalculatorError('expression')
      const n = unary(); depth--; return negative ? -n : n
    }
    return power()
  }
  function product(): number {
    let n = unary()
    while (tokens[i] === '*' || tokens[i] === '/') {
      const op = tokens[i++], rhs = unary()
      if (op === '/' && rhs === 0) throw new CalculatorError('zero')
      n = finite(op === '*' ? n * rhs : n / rhs)
    }
    return n
  }
  function sum(): number {
    let n = product()
    while (tokens[i] === '+' || tokens[i] === '-') { const op = tokens[i++], rhs = product(); n = finite(op === '+' ? n + rhs : n - rhs) }
    return n
  }
  const result = sum()
  if (i !== tokens.length) throw new CalculatorError('expression')
  return Object.is(result, -0) ? 0 : result
}
export function displayResult(value: number): string { return Number(value.toPrecision(12)).toString() }
