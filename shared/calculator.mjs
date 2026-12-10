export class CalculatorError extends Error {}

/** Small arithmetic grammar: no JavaScript evaluation or property access; only explicit parameter bindings. */
export function calculate(source, mode = 'DEG', parameters = {}, validate = false) {
  const input = source.replace(/,/g, '.').replace(/×/g, '*').replace(/[÷]/g, '/').replace(/−/g, '-').replace(/π/g, 'pi')
  if (input.length > 500) throw new CalculatorError('expression')
  const tokens = input.match(/(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?|[a-z][a-z0-9]*|[^\s]/gi) ?? []
  let i = 0, depth = 0
  function finite(n) { if (!validate && !Number.isFinite(n)) throw new CalculatorError('domain'); return n }
  function atom() {
    if (++depth > 64) throw new CalculatorError('expression')
    const raw = tokens[i++]
    const token = raw?.toLowerCase()
    let n
    if (token === '(') { n = sum(); if (tokens[i++] !== ')') throw new CalculatorError('expression') }
    else if (raw && Object.hasOwn(parameters, raw)) n = parameters[raw]
    else if (token === 'pi') n = Math.PI
    else if (token === 'e') n = Math.E
    else if (token && /^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(token)) n = Number(token)
    else if (token && ['sqrt', 'sin', 'cos', 'tan', 'ln', 'log'].includes(token)) {
      if (tokens[i++] !== '(') throw new CalculatorError('expression')
      const value = sum()
      if (tokens[i++] !== ')') throw new CalculatorError('expression')
      const angle = mode === 'DEG' ? value * Math.PI / 180 : value
      if (!validate && token === 'tan' && Math.abs(Math.cos(angle)) < 1e-14) throw new CalculatorError('domain')
      n = token === 'sqrt' ? Math.sqrt(value) : token === 'ln' ? Math.log(value) : token === 'log' ? Math.log10(value)
        : token === 'sin' ? Math.sin(angle) : token === 'cos' ? Math.cos(angle) : Math.tan(angle)
    } else throw new CalculatorError('expression')
    depth--; return finite(n)
  }
  function power() {
    let n = atom()
    while (tokens[i] === '%') { i++; n /= 100 }
    if (tokens[i] === '^') { i++; n = finite(n ** unary()) }
    return n
  }
  function unary() {
    if (tokens[i] === '+' || tokens[i] === '-') {
      const negative = tokens[i++] === '-'
      if (++depth > 64) throw new CalculatorError('expression')
      const n = unary(); depth--; return negative ? -n : n
    }
    return power()
  }
  function product() {
    let n = unary()
    while (tokens[i] === '*' || tokens[i] === '/') {
      const op = tokens[i++], rhs = unary()
      if (!validate && op === '/' && rhs === 0) throw new CalculatorError('zero')
      n = finite(op === '*' ? n * rhs : n / rhs)
    }
    return n
  }
  function sum() {
    let n = product()
    while (tokens[i] === '+' || tokens[i] === '-') { const op = tokens[i++], rhs = product(); n = finite(op === '+' ? n + rhs : n - rhs) }
    return n
  }
  const result = sum()
  if (i !== tokens.length) throw new CalculatorError('expression')
  return Object.is(result, -0) ? 0 : result
}
export function displayResult(value) { return Number(value.toPrecision(12)).toString() }
