export interface ContentBlock { kind: 'text' | 'code'; text: string; language?: string }

function codeLine(line: string): boolean {
  const text = line.trim()
  return /^(?:\/\/|\/\*|#(?:include|define)\b)/.test(text)
    || /^(?:[{}][;,]?|}\s*(?:else|catch)\b.*)$/.test(text)
    || /^(?:const|let|var|int|float|double|bool|boolean|char|unsigned|long|void|String|static|volatile|return|throw|break|continue|import|export|class|interface|type|function|public|private|protected)\b.*[;={}]/.test(text)
    || /^(?:if|else if|else|for|while|switch|catch)\b.*[({]/.test(text)
    || /^[\w.]+\s*(?:\([^;]*\)|(?:\+\+|--)|(?:[+*/%-]?=|=>)\s*.+);\s*(?:\/\/.*)?$/.test(text)
}

function plainBlocks(text: string): ContentBlock[] {
  const lines = text.split('\n'), blocks: ContentBlock[] = []
  let prose: string[] = []
  for (let i = 0; i < lines.length;) {
    if (!codeLine(lines[i]!)) { prose.push(lines[i++]!); continue }
    let end = i + 1
    while (end < lines.length && (codeLine(lines[end]!) || /^\s+\S/.test(lines[end]!) || !lines[end]!.trim())) end++
    while (end > i + 1 && !lines[end - 1]!.trim()) end--
    // Require a separate paragraph or multiple code lines to avoid recasting prose.
    if (end === i + 1 && i > 0 && lines[i - 1]!.trim()) { prose.push(lines[i++]!); continue }
    if (prose.length) { blocks.push({ kind: 'text', text: prose.join('\n') + '\n' }); prose = [] }
    blocks.push({ kind: 'code', text: lines.slice(i, end).join('\n') })
    i = end
  }
  if (prose.length) blocks.push({ kind: 'text', text: (blocks.length ? '\n' : '') + prose.join('\n') })
  return blocks.length ? blocks : [{ kind: 'text', text }]
}

export function contentBlocks(text: string): ContentBlock[] {
  const source = text.replace(/\r\n/g, '\n'), result: ContentBlock[] = []
  const fences = /^```([\w+#.-]*)[^\S\n]*\n([\s\S]*?)^```[^\S\n]*(?:\n|$)/gm
  let start = 0
  for (const match of source.matchAll(fences)) {
    if (match.index! > start) result.push(...plainBlocks(source.slice(start, match.index)))
    result.push({ kind: 'code', text: match[2]!.replace(/\n$/, ''), language: match[1] || undefined })
    start = match.index! + match[0].length
  }
  if (start < source.length || !result.length) result.push(...plainBlocks(source.slice(start)))
  return result.map((block, index) => {
    if (block.kind !== 'text') return block
    let text = block.text
    if (result[index - 1]?.kind === 'code') text = text.replace(/^\n+/, '')
    if (result[index + 1]?.kind === 'code') text = text.replace(/\n+$/, '')
    return { ...block, text }
  }).filter(block => block.text.length > 0)
}
