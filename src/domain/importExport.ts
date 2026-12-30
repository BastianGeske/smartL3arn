import { checkDataSize, MAX_SNAPSHOT_BYTES } from '../../shared/data-validation.mjs'
import { todayStr } from './dates'
import type { AppData, Card, Deck, TaskDefinition } from './types'
import { normalizeTask, taskSolution } from '../../shared/tasks.mjs'
import { taskQuestion } from './tasks'
import { t } from '../i18n'

export interface ParsedCard {
  front: string
  back: string
}

export function genId(): string {
  return Math.random().toString(36).slice(2, 9) + Date.now().toString(36)
}

export function createCard(front: string, back: string, task?: TaskDefinition): Card {
  const normalized = task ? normalizeTask(task, front) : undefined
  return {
    id: genId(),
    front,
    back: normalized ? taskSolution(normalized, front) ?? back : back,
    ...(normalized ? { task: normalized } : {}),
    interval: 0,
    repetitions: 0,
    easeFactor: 2.5,
    dueDate: todayStr(),
  }
}

export function parseCards(text: string): ParsedCard[] {
  const appExport = text.replace(/^\uFEFF/, '').startsWith('#smartL3arn-csv:1\n')
  const content = text.replace(/^\uFEFF/, '')
  const firstLine = content
    .split(/\r\n|\r|\n/)
    .map((line) => line.trim())
    .find((line) => line && !line.startsWith('#'))
  if (!firstLine) return []
  let inQuote = false
  let atFieldStart = true
  let tabDelimited = false
  for (let index = 0; index < firstLine.length; index += 1) {
    const character = firstLine[index]
    if (inQuote) {
      if (character === '"') {
        if (firstLine[index + 1] === '"') index += 1
        else inQuote = false
      }
    } else if (character === '\t') {
      tabDelimited = true
      break
    } else if (character === ',') {
      atFieldStart = true
    } else if (character === '"' && atFieldStart) {
      inQuote = true
      atFieldStart = false
    } else if (character.trim()) {
      atFieldStart = false
    }
  }
  const rows = /^#separator:tab(?:\r\n|\r|\n)/i.test(content)
    ? parseDelimitedRecords(content, true, '\t').filter(row => row.length > 1 || row[0])
    : tabDelimited
    ? content.split(/\r\n|\r|\n/)
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith('#'))
      .map((line) => line.split('\t').map((field) => field.trim()))
    : parseDelimitedRecords(content, true).filter((row) => row.length > 1 || row[0])
  const ankiHtml = /^#separator:tab(?:\r\n|\r|\n)#html:true(?:\r\n|\r|\n)/i.test(content)
  const readField = (field: string) => ankiHtml
    ? field.trim().replace(/<br>/g, '\n').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
    : appExport && field.trim().startsWith("''") ? field.trim().slice(1) : appExport ? field.trim().replace(/^'(?=[\s\u0000-\u001f]*[=+@-]|[\t\r\n])/, '') : field.trim()
  const cards: ParsedCard[] = []
  rows.forEach((parts, index) => {
    if (!ankiHtml && index === 0 && parts.length === 2
      && parts[0].toLowerCase() === 'front' && parts[1].toLowerCase() === 'back') return
    if (parts.length > 2) throw new SyntaxError('Expected exactly two columns.')
    if (parts.length >= 2 && parts[0].trim() && parts[1].trim()) {
      cards.push({ front: readField(parts[0]), back: readField(parts[1]) })
    }
  })
  return cards
}

export function parseCsvLine(line: string): string[] {
  return parseDelimitedRecords(line)[0] || ['']
}

function parseDelimitedRecords(text: string, skipComments = false, delimiter = ','): string[][] {
  const result: string[][] = []
  let row: string[] = []
  let inQuote = false
  let atFieldStart = true
  let current = ''
  const finishRow = () => {
    result.push([...row, current.trim()])
    row = []
    current = ''
    atFieldStart = true
  }
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index]
    if (skipComments && !inQuote && !row.length && atFieldStart && character === '#') {
      while (index + 1 < text.length && !/[\r\n]/.test(text[index + 1])) index += 1
      continue
    }
    // Quotes within ordinary text (such as inch marks) are literal characters.
    if (character === '"' && (inQuote || atFieldStart)) {
      if (inQuote && text[index + 1] === '"') {
        current += '"'
        index += 1
      } else {
        inQuote = !inQuote
        atFieldStart = false
      }
    } else if (character === delimiter && !inQuote) {
      row.push(current.trim())
      current = ''
      atFieldStart = true
    } else if ((character === '\r' || character === '\n') && !inQuote) {
      finishRow()
      if (character === '\r' && text[index + 1] === '\n') index += 1
    } else {
      current += character
      if (character.trim()) atFieldStart = false
    }
  }
  if (inQuote) throw new SyntaxError('Unterminated quoted CSV field.')
  finishRow()
  return result
}

export function csvEscape(value: unknown): string {
  const text = String(value ?? '')
  // Quoting alone does not prevent spreadsheet applications from evaluating formulas.
  if (/^[\s\u0000-\u001f]*[=+\-@]/.test(text) || /^[\t\r\n]/.test(text)) {
    return `"'${text.replace(/"/g, '""')}"`
  }
  if (/[",\r\n]/.test(text) || /^\s*#/.test(text)) return `"${text.replace(/"/g, '""')}"`
  return text
}

export function backupJson(data: AppData | Deck): string {
  const output = 'decks' in data && data.learningPaths ? { ...data, learningPaths: data.learningPaths.map(row => ({ ...row, content: { ...row.content, schemaVersion: Math.max(2, row.content.schemaVersion) } })) } : data
  const raw = JSON.stringify(output)
  checkDataSize(raw, 'decks' in data ? MAX_SNAPSHOT_BYTES : undefined)
  return raw
}

export function deckFilename(name: string): string {
  return (name || 'deck').replace(/[/\\:*?"<>|]+/g, '-').replace(/\s+/g, '_')
}

export function deckToCsv(deck: Deck): string {
  const escaped = (value: string) => value.startsWith("'") ? csvEscape("'" + value) : csvEscape(value)
  return '#smartL3arn-csv:1\n' + [
    ['front', 'back'],
    ...deck.cards.map((card) => [escaped(taskQuestion(card)), escaped(card.task?.kind === 'true_false' ? t(card.task.correct ? 'task.true' : 'task.false') + (card.task.explanation ? '\n\n' + card.task.explanation : '') : card.back)]),
  ].map((row) => row.join(',')).join('\n')
}

export function deckToAnkiText(deck: Deck): string {
  const field = (value: unknown) => String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\t/g, ' ')
    .replace(/\r\n|\r|\n/g, '<br>')
  const rows = deck.cards.map(card => [
    field(taskQuestion(card)),
    field(card.task?.kind === 'true_false' ? t(card.task.correct ? 'task.true' : 'task.false') + (card.task.explanation ? '\n\n' + card.task.explanation : '') : card.back),
  ])
  if (rows.some(([front]) => front.trimStart().startsWith('#'))) {
    // Anki's explicit separator directive lets us quote fields unambiguously,
    // while unmarked legacy TXT continues to treat ordinary quotes literally.
    const quoted = rows.map(row => row.map(value => '"' + value.replace(/"/g, '""') + '"').join('\t'))
    return ['#separator:Tab', '#html:true', ...quoted].join('\n')
  }
  return rows.map(row => row.join('\t')).join('\n')
}
