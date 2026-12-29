import { describe, expect, it } from 'vitest'
import { contentBlocks } from './contentBlocks'

describe('code examples in learning content', () => {
  it('preserves fenced code literally, including indentation, math-like text and HTML', () => {
    const code = 'const price = "$25";\n  const html = "<script>alert(1)</script>";\n// **not bold**'
    const blocks = contentBlocks('Frage\n\n```typescript\n' + code + '\n```\nErklärung')
    expect(blocks.find(b => b.kind === 'code')).toEqual({ kind: 'code', text: code, language: 'typescript' })
    expect(blocks.filter(b => b.kind === 'text').map(b => b.text).join('')).toContain('Erklärung')
  })
  it('recognises existing unfenced Arduino examples without changing indentation', () => {
    const code = 'void loop() {\n  int x = 17 / 5;\n  Serial.println(x);\n}'
    expect(contentBlocks('Was wird ausgegeben?\n\n' + code)).toContainEqual({ kind: 'code', text: code })
  })
  it('separates multiple examples and intervening explanations', () => {
    const blocks = contentBlocks('Variante A:\nint x = 1;\nx++;\n\nVariante B:\nint x = 2;\nx--;\n\nWas ändert sich?')
    expect(blocks.filter(b => b.kind === 'code').map(b => b.text)).toEqual(['int x = 1;\nx++;', 'int x = 2;\nx--;'])
    expect(blocks.filter(b => b.kind === 'text').map(b => b.text).join('')).toContain('Variante B:')
  })
  it('supports an isolated statement after a question paragraph', () => {
    expect(contentBlocks('Was passiert?\n\nSerial.println(17 % 5);').filter(b => b.kind === 'code')).toHaveLength(1)
  })
  it.each(['Ein einfacher Satz; noch ein Satz.', 'Die Formel lautet \\(x=2\\).', '$25 und **wichtig**', '**Frage** \\(x+1\\)', '* Ein Listeneintrag', '1. Erster Schritt\n2. Zweiter Schritt', '<script>alert(1)</script>'])('leaves normal text unchanged: %s', text => {
    expect(contentBlocks(text)).toEqual([{ kind: 'text', text }])
  })
  it('keeps fenced HTML and CSS without relying on automatic recognition', () => {
    expect(contentBlocks('```html\n<main>Hallo</main>\n```')[0]).toEqual({ kind: 'code', text: '<main>Hallo</main>', language: 'html' })
    expect(contentBlocks('```css\nmain { color: red; }\n```')[0]?.language).toBe('css')
  })
  it('normalises CRLF line endings and retains empty lines within a code example', () => {
    expect(contentBlocks('```cpp\r\nint x = 1;\r\n\r\nx++;\r\n```')[0]?.text).toBe('int x = 1;\n\nx++;')
  })
})
