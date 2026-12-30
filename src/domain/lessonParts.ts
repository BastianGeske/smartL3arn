/** Splits an explanation at blank lines, keeping code fences and display formulas together. */
export function lessonParts(text: string): string[] {
  const parts: string[] = []
  let lines: string[] = [], fence = false, math = false
  const flush = () => {
    const part = lines.join('\n').trim()
    lines = []
    if (part) parts.push(part)
  }
  for (const line of text.split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence
    else if (!fence) {
      if ((line.match(/\$\$/g)?.length ?? 0) % 2) math = !math
      if (line.includes('\\[')) math = true
      if (line.includes('\\]')) math = false
    }
    if (!fence && !math && !line.trim()) flush()
    else lines.push(line)
  }
  flush()
  // A heading or a single short line belongs to the paragraph that follows it.
  return parts.reduce<string[]>((merged, part) => {
    const last = merged.at(-1)
    if (last !== undefined && last.length < 60 && !last.includes('\n')) merged[merged.length - 1] = last + '\n\n' + part
    else merged.push(part)
    return merged
  }, [])
}
