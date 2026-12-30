export class CalculatorError extends Error {}

/** Small arithmetic grammar: no JavaScript evaluation or property access; only explicit parameter bindings. */
export function calculate(source, mode = 'DEG', parameters = {}, validate = false) {
  const input = source.replace(/,/g, '.').replace(/×/g, '*').replace(/[÷]/g, '/').replace(/−/g, '-').replace(/π/g, 'pi')
  if (input.length > 500) throw new CalculatorError('expression')
  const tokens = input.match(/(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?|[a-z][a-z0-9]*|[^\s]/gi) ?? []
  return evaluate(tokens, mode, parameters, validate)
}

function evaluate(tokens, mode, parameters, validate, exact = false) {
  let i = 0, depth = 0
  function finite(n) { if (!exact && !validate && !Number.isFinite(n)) throw new CalculatorError('domain'); return n }
  function atom() {
    if (++depth > 64) throw new CalculatorError('expression')
    const raw = tokens[i++]
    const token = raw?.toLowerCase()
    let n
    if (token === '(') { n = sum(); if (tokens[i++] !== ')') throw new CalculatorError('expression') }
    else if (raw && Object.hasOwn(parameters, raw)) n = parameters[raw]
    else if (exact) throw new CalculatorError('expression')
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
    if (tokens[i] === '^') { i++; n = exact ? rationalPower(n, unary()) : finite(n ** unary()) }
    return n
  }
  function unary() {
    if (tokens[i] === '+' || tokens[i] === '-') {
      const negative = tokens[i++] === '-'
      if (++depth > 64) throw new CalculatorError('expression')
      const n = unary(); depth--; return negative ? (exact ? [-n[0], n[1]] : -n) : n
    }
    return power()
  }
  function product() {
    let n = unary()
    while (tokens[i] === '*' || tokens[i] === '/') {
      const op = tokens[i++], rhs = unary()
      if (exact) {
        const [a, b] = n, [c, d] = rhs
        n = op === '*' ? rational(a * c, b * d) : rational(a * d, b * c)
        continue
      }
      if (!validate && op === '/' && rhs === 0) throw new CalculatorError('zero')
      n = finite(op === '*' ? n * rhs : n / rhs)
    }
    return n
  }
  function sum() {
    let n = product()
    while (tokens[i] === '+' || tokens[i] === '-') {
      const op = tokens[i++], rhs = product()
      if (exact) {
        const [a, b] = n, [c, d] = rhs
        n = rational(a * d + (op === '+' ? c : -c) * b, b * d)
      } else n = finite(op === '+' ? n + rhs : n - rhs)
    }
    return n
  }
  const result = sum()
  if (i !== tokens.length) throw new CalculatorError('expression')
  return Object.is(result, -0) ? 0 : result
}
export function displayResult(value) { return Number(value.toPrecision(12)).toString() }

// Algebra uses the same operator precedence as the calculator, with bounded exact fractions.
const limit = 1n << 4096n
function rational(n, d) {
  if (!d) throw new CalculatorError('zero')
  if (d < 0n) { n = -n; d = -d }
  let a = n < 0n ? -n : n, b = d
  if (a >= limit || b >= limit) throw new CalculatorError('limit')
  while (b) { const r = a % b; a = b; b = r }
  return [n / a, d / a]
}
function rationalPower([n, d], [power, denominator]) {
  if (denominator !== 1n || power < -64n || power > 64n) throw new CalculatorError('limit')
  if (!n && !power) throw new CalculatorError('zero')
  if (power < 0n) { power = -power; [n, d] = [d, n] }
  if (Math.max(n.toString(2).length, d.toString(2).length) * Number(power) > 4096) throw new CalculatorError('limit')
  return rational(n ** power, d ** power)
}

function algebraTokens(source, variables, bindings) {
  const invalid = () => { throw new CalculatorError('expression') }
  if (source.length > 500) invalid()
  const input = source.replace(/\\left\s*\(/g, '(').replace(/\\right\s*\)/g, ')')
    .replace(/\\(?:cdot|times)(?![a-zA-Z])|[·×]/g, '*').replace(/\\div(?![a-zA-Z])|÷/g, '/')
    .replace(/\\pi(?![a-zA-Z])/g, 'π')
    .replace(/−/g, '-').replace(/\{,\}|,/g, '.').replace(/²/g, '^{2}').replace(/³/g, '^{3}')
  // Avoid reading function names and scientific notation as products of variables.
  if (/sin|cos|tan|log|ln|sqrt|exp|abs|pi|(?:[fgh]|[a-z]{2,})\s*\(|\d[eE][+-]?\d/i.test(input)) invalid()
  const raw = input.match(/\\[a-zA-Z]+|\d+(?:\.\d+)?|\.\d+|\S/g) ?? []
  let i = 0
  function group(end, depth) {
    if (depth > 64) invalid()
    const out = []
    function braced() {
      if (raw[i++] !== '{') invalid()
      return group('}', depth + 1)
    }
    function argument() {
      if (raw[i] === '{') return braced()
      // TeX consumes one unbraced token per argument, so \frac12 means 1/2.
      const next = raw[i]
      if (/^\d+$/.test(next)) {
        const digit = next[0]
        if (next.length > 1) raw[i] = next.slice(1)
        else i++
        bindings[digit] = [BigInt(digit), 1n]
        return [digit]
      }
      if (/^[a-zA-Zπ]$/.test(next)) { i++; variables.add(next); return [next] }
      invalid()
    }
    while (i < raw.length && raw[i] !== end) {
      const token = raw[i++]
      if (['+', '-', '*', '/'].includes(token)) { out.push(token); continue }
      if (token === '^') {
        const bracedPower = raw[i] === '{'
        if (bracedPower) i++
        const sign = ['+', '-'].includes(raw[i]) ? raw[i++] : ''
        const power = raw[i++]
        if (!/^\d+$/.test(power) || Number(power) > 64 || (bracedPower && raw[i++] !== '}') || raw[i] === '^') invalid()
        bindings[power] = [BigInt(power), 1n]
        out.push('^', ...(sign ? [sign] : []), power)
        continue
      }
      const previous = out.at(-1)
      if (previous && !['+', '-', '*', '/'].includes(previous)) {
        if (/^[\d.]/.test(token) || out.at(-2) === '/') invalid()
        out.push('*')
      }
      if (token === '(' || token === '{') out.push('(', ...group(token === '(' ? ')' : '}', depth + 1), ')')
      else if (/^\\[dt]?frac$/.test(token)) {
        const numerator = argument(), denominator = argument()
        // Only a numerical fraction after a number can denote a mixed number.
        if (/^[\d.]/.test(previous) && ![...numerator, ...denominator].some(part => /^[a-zA-Zπ]$/.test(part))) invalid()
        out.push('(', '(', ...numerator, ')', '/', '(', ...denominator, ')', ')')
      }
      else if (/^[a-zA-Zπ]$/.test(token)) { variables.add(token); out.push(token) }
      else if (/^[\d.]/.test(token) && token !== '.') {
        const [whole, fraction = ''] = token.split('.')
        bindings[token] = rational(BigInt(whole + fraction), 10n ** BigInt(fraction.length))
        out.push(token)
      } else invalid()
    }
    if (!out.length || (end && raw[i++] !== end)) invalid()
    return out
  }
  const tokens = group(null, 0)
  if (tokens.length > 500) invalid()
  return tokens
}

function normalizeFormula(source) {
  const input = source.replace(/\\left\s*\(/g, '(').replace(/\\right\s*\)/g, ')')
    .replace(/([_^])\s*\{\s*([a-zA-Z0-9])\s*\}/g, '$1$2')
    .replace(/\\sqrt(?![a-zA-Z])\s*([a-zA-Z0-9])/g, '\\sqrt{$1}')
  // Keep command boundaries (\sin x) and separate names/numbers intact.
  return (input.match(/\\[a-zA-Z]+|\\[\s\S]|[a-zA-Z0-9]+|\S/g) ?? []).join(' ')
}

function identicalFormulaInput(source) {
  const invalid = () => { throw new CalculatorError('expression') }
  const input = source.replace(/\\left\s*\(/g, '(').replace(/\\right\s*\)/g, ')')
    .replace(/\\(?:cdot|times)(?![a-zA-Z])|[·×]/g, '*').replace(/\\div(?![a-zA-Z])|÷/g, '/')
    .replace(/−/g, '-').replace(/\{,\}|,/g, '.')
  for (const [, name] of input.matchAll(/\\?([a-zA-Z]+)\s*[(\{]/g)) {
    if (!['sqrt', 'sin', 'cos', 'tan', 'ln', 'log', 'frac', 'dfrac', 'tfrac'].includes(name)) invalid()
  }
  const raw = input.match(/\\[a-zA-Z]+|(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?|(?:sqrt|sin|cos|tan|ln|log|pi)(?![a-zA-Z])|[a-zA-Z]\s*_\s*(?:\{\s*[a-zA-Z0-9]+\s*\}|[a-zA-Z0-9])|[a-zA-Zπ]|\S/g) ?? []
  let i = 0
  function argument(depth) {
    if (depth > 64) invalid()
    if (raw[i] === '{') { i++; return '(' + group('}', depth + 1) + ')' }
    const token = raw[i]
    // Unbraced TeX arguments consume one digit or symbol, not a whole number.
    if (/^\d+$/.test(token)) {
      if (token.length > 1) raw[i] = token.slice(1)
      else i++
      return token[0]
    }
    if (/^[a-zA-Zπ]$/.test(token) || token === '\\pi') { i++; return token === '\\pi' || token === 'π' ? 'pi' : token }
    invalid()
  }
  function group(end, depth) {
    if (depth > 64) invalid()
    const out = []
    let previous
    while (i < raw.length && raw[i] !== end) {
      const token = raw[i++]
      if (['+', '-', '*', '/', '^', '%'].includes(token)) {
        if (token === '^' && out.at(-2) === '^') invalid()
        out.push(token); previous = undefined; continue
      }
      let atom, kind
      if (token === '(' || token === '{') { atom = '(' + group(token === '(' ? ')' : '}', depth + 1) + ')'; kind = 'group' }
      else if (/^\\[dt]?frac$/.test(token)) {
        // A number followed by a fraction can denote a mixed number.
        if (previous === 'number') invalid()
        atom = '(' + argument(depth + 1) + '/' + argument(depth + 1) + ')'; kind = 'fraction'
      } else if (/^\\?(?:sqrt|sin|cos|tan|ln|log)$/.test(token)) {
        let value
        if (raw[i] === '(' || raw[i] === '{') { const open = raw[i++]; value = group(open === '(' ? ')' : '}', depth + 1) }
        else if (token === '\\sqrt') value = argument(depth + 1)
        else invalid()
        atom = token.replace('\\', '') + '(' + value + ')'; kind = 'function'
      } else if (['\\pi', 'π', 'pi', 'e'].includes(token)) { atom = token === 'e' ? 'e' : 'pi'; kind = 'constant' }
      else if (/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(token)) { atom = token; kind = 'number' }
      else if (/^[a-zA-Z](?:\s*_[\s\S]+)?$/.test(token)) { atom = token.replace(/[\s_{}]/g, ''); kind = 'variable' }
      else invalid()
      if (previous) {
        // Do not turn separated numbers or variable function calls into products.
        if (kind === 'number' || out.at(-2) === '/' || (previous === 'variable' && kind === 'group')) invalid()
        out.push('*')
      }
      out.push(atom); previous = kind
    }
    if (!out.length || (end && raw[i++] !== end)) invalid()
    return out.join(' ')
  }
  return group(null, 0)
}

function validIdenticalFormula(source, assigned) {
  // Validate additional notations only after their normalized text matches.
  let input
  try { input = identicalFormulaInput(source) }
  catch (error) { if (error instanceof CalculatorError) return false; throw error }
  const parameters = Object.create(null)
  for (const name of input.match(/[a-zA-Z][a-zA-Z0-9]*/g) ?? []) {
    if (name === assigned) return false
    if (['sqrt', 'sin', 'cos', 'tan', 'ln', 'log', 'pi', 'e'].includes(name)) continue
    parameters[name] = 0
  }
  // A syntax match must still have at least one defined evaluation.
  for (const point of [0, 1, -1, 2]) {
    for (const name of Object.keys(parameters)) parameters[name] = point
    try { calculate(input, 'RAD', parameters); return true }
    catch (error) { if (!(error instanceof CalculatorError)) throw error }
  }
  return false
}

// d is otherwise an ordinary variable and would cancel: dy/dx is not y/x.
const derivative = /\\[dt]?frac\s*\{\s*d\s*(?:\^\s*\{?\s*\d+\s*\}?)?\s*[a-zA-Z]?\s*\}\s*\{\s*d\s*[a-zA-Z]|\}\s*\{\s*d\s*[a-zA-Z]\s*(?:\^\s*\{?\s*\d+\s*\}?)?\s*\}/

export function compareFormulas(actual, expected) {
  let assigned
  if (actual.length > 500 || expected.length > 500) return 'unknown'
  if (actual.includes('=') || expected.includes('=')) {
    const assignment = /^\s*([a-zA-Z])\s*=([^=]+)$/
    const a = assignment.exec(actual), b = assignment.exec(expected)
    if ((actual.includes('=') && !a) || (expected.includes('=') && !b) || (a && b && a[1] !== b[1])) return 'unknown'
    assigned = (a ?? b)[1]
    actual = a ? a[2] : actual; expected = b ? b[2] : expected
  }
  // Derivatives are only recognised as written; anything else is left to the learner.
  if (derivative.test(actual) || derivative.test(expected)) {
    return normalizeFormula(actual) === normalizeFormula(expected)
      && validIdenticalFormula(actual, assigned) && validIdenticalFormula(expected, assigned) ? 'equivalent' : 'unknown'
  }
  const variables = new Set(), bindings = Object.create(null)
  function sample(tokens) {
    try { return evaluate(tokens, 'DEG', bindings, false, true) }
    catch (error) {
      if (error instanceof CalculatorError && error.message === 'zero') return null
      throw error
    }
  }
  try {
    const left = algebraTokens(actual, variables, bindings), right = algebraTokens(expected, variables, bindings)
    if (assigned && variables.has(assigned)) return 'unknown'
    const names = [...variables].sort()
    let state = 123456789, matches = 0, domainMismatch = false
    for (let attempt = 0; attempt < (names.length ? 60 : 1); attempt++) {
      for (const name of names) {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0
        // π stays a shared symbolic constant, never a floating-point approximation.
        bindings[name] = name === 'π' ? rational(BigInt(3001 + state % 997), 1000n)
          : attempt < 3 ? [BigInt([0, 1, -1][attempt]), 1n] : rational(BigInt(state % 20001 - 10000), 1000n)
      }
      const a = sample(left), b = sample(right)
      if (!a || !b) { if (a !== b) domainMismatch = true; continue }
      if (a[0] !== b[0] || a[1] !== b[1]) return 'different'
      if (++matches === (names.length ? 20 : 1)) return domainMismatch ? 'unknown' : 'equivalent'
    }
  } catch (error) {
    if (!(error instanceof CalculatorError)) throw error
    const left = normalizeFormula(actual), right = normalizeFormula(expected)
    if (left === right && validIdenticalFormula(actual, assigned) && validIdenticalFormula(expected, assigned)) return 'equivalent'
  }
  return 'unknown'
}
