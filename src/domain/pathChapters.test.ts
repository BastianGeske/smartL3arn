import { describe, expect, it } from 'vitest'
import example from '../../docs/learning-path.example.json'
import rounds from '../../docs/learning-path.rounds.example.json'
import activeExample from '../../docs/learning-path.v3.example.json'
import { lessonParts } from './lessonParts'
import { correctionCases, recordAttempt } from './pathEvidence'
import { freshProgress, freshStep, normalizePath, normalizePaths, type SavedPath } from '../../shared/learning-paths.mjs'
import { advance, assist, gradeLocal, position, relearnObjective, skipToCheck, rateSelf, startSelfRating, switchObjective } from './learningPath'
import { chapterTestPosition, editChapterTest, gradeChapterTest, lockedObjective, nextChapterCase, pendingChapterTest, rateChapterCase, startChapterRating, startChapterTest } from './pathChapters'
import { dueObjectives, gradeReview, revisitCompleted, startReview, startReviewRating } from './pathReview'
import { backupJson } from './importExport'

const start = (): SavedPath => ({ content: normalizePath(example), progress: freshProgress() })
const reload = (row: SavedPath) => normalizePaths([JSON.parse(JSON.stringify(row))])[0]!
function firstPassed() {
  const row = start()
  row.progress = advance(row)
  row.progress = gradeLocal(row, { kind: 'text', value: '6' })
  row.progress = advance(row)
  row.progress = gradeLocal(row, { kind: 'text', value: '15' })
  return row
}
function solve(row: SavedPath) {
  const task = chapterTestPosition(row).activity!.task
  if (task.kind === 'calculation' && task.answer.kind === 'number') return { kind: 'text' as const, value: task.answer.value }
  if (task.kind === 'cloze') return { kind: 'fields' as const, values: Object.fromEntries(task.gaps.map(g => [g.id, g.answer])) }
  throw new Error('unexpected task')
}

describe('chapter gate', () => {
  it('keeps later chapters locked until the chapter test is passed', () => {
    const row = firstPassed()
    expect(lockedObjective(row, 'wechsel')).toBe(true)
    expect(advance(row)).toBe(row.progress)
    expect(switchObjective(start(), 'wechsel').activeObjectiveId).toBeUndefined()
    expect(pendingChapterTest(row)?.id).toBe('grundwert')
    row.progress = startChapterTest(row)
    const first = chapterTestPosition(row).activity!.id
    row.progress = gradeChapterTest(row, { kind: 'text', value: '999' })
    row.progress = reload(row).progress
    row.progress = nextChapterCase(row)
    expect(chapterTestPosition(row).activity!.id).not.toBe(first)
    expect(row.progress.completedChapters).toEqual([])
    row.progress = gradeChapterTest(reload(row), solve(row))
    row.progress = nextChapterCase(row)
    expect(row.progress.completedChapters).toEqual(['grundwert'])
    expect(row.progress.chapterTest).toBeUndefined()
    expect(lockedObjective(row, 'wechsel')).toBe(false)
    expect(position(reload(row)).goal?.id).toBe('wechsel')
  })

  it('does not change review scheduling or retention', () => {
    const row = firstPassed()
    const before = row.progress.reviews![0]!
    row.progress = startChapterTest(row)
    row.progress = gradeChapterTest(row, solve(row))
    row.progress = nextChapterCase(row)
    const { seen, ...after } = row.progress.reviews![0]!
    const { seen: previous, ...expected } = before
    expect(after).toEqual(expected)
    expect(seen.length).toBeGreaterThan(previous.length)
  })

  it('keeps progress saved before the gate usable', () => {
    const row = firstPassed()
    delete row.progress.completedChapters
    expect(reload(row).progress.completedChapters).toEqual(['grundwert'])
    const started = start()
    delete started.progress.completedChapters
    started.progress = { ...started.progress, activeObjectiveId: 'wechsel', phase: 'practice',
      draft: { kind: 'fields', values: {} } }
    expect(lockedObjective(reload(started), 'wechsel')).toBe(false)
  })

  it('never locks behind code evidence that only the AI can judge', () => {
    const row = start()
    const goal = row.content.chapters[0]!.objectives[0]!
    goal.requiredEvidence = 'code'
    expect(lockedObjective(row, 'wechsel')).toBe(false)
  })
})

describe('schema 3', () => {
  const recognition = { kind: 'single_choice' as const, options: [{ id: 'a', text: '1' }, { id: 'b', text: '2' }], correctIds: ['a'] }
  it('rejects recognition only in new self-checks', () => {
    const content = normalizePath({ ...example, schemaVersion: 3 })
    content.chapters[0]!.objectives[0]!.practice.task = recognition
    expect(() => normalizePath(content)).not.toThrow()
    content.chapters[0]!.objectives[0]!.checks[0]!.task = recognition
    expect(() => normalizePath(content)).toThrow('produced answer')
    expect(() => normalizePath({ ...content, schemaVersion: 2 })).not.toThrow()
  })
})

describe('self-rated explanations', () => {
  function explaining() {
    const row = firstPassed()
    row.progress.completedChapters = ['grundwert']
    row.progress = advance(row)
    row.progress = gradeLocal(row, { kind: 'fields', values: { basis: '50', prozent: '20' } })
    row.progress = advance(row)
    row.progress = { ...row.progress, mode: 'written', prose: 'Meine Erklärung' }
    return row
  }
  it('fixes the answer before the reference is shown and survives a reload', () => {
    const row = explaining()
    row.progress = startSelfRating(row)
    row.progress = reload(row).progress
    expect(row.progress.selfRating).toBe('Meine Erklärung')
    const met = position(row).activity!.written!.criteria.map(c => c.id)
    row.progress = rateSelf(row, met)
    expect(row.progress.passed).toContain('wechsel')
    expect(reload(row).progress.lastPass?.result?.selfRated).toBe(true)
  })
  it('does not pass with a missing criterion', () => {
    const row = explaining()
    row.progress = startSelfRating(row)
    row.progress = rateSelf(row, [])
    expect(row.progress.passed).toEqual(['anteil'])
    expect(row.progress.outcome).toBe('retry')
    expect(row.progress.selfRating).toBeUndefined()
  })
})

describe('help, pauses and explanation-only checks', () => {
  it('counts a consulted lesson against the open chapter case', () => {
    const row = firstPassed()
    row.progress = startChapterTest(row)
    expect(row.progress.lastPass).toBeUndefined()
    row.progress = revisitCompleted(row, 'anteil')
    row.progress = gradeChapterTest(reload(row), solve(row))
    expect(row.progress.chapterTest?.result).toMatchObject({ assisted: true })
    row.progress = nextChapterCase(row)
    expect(row.progress.chapterTest?.queue).toEqual(['anteil'])
    expect(row.progress.chapterTest?.assisted).toBeUndefined()
  })

  it('does not treat a merely queued lesson as started work', () => {
    const row = firstPassed()
    row.progress = { ...row.progress, pausedObjectives: [{ objectiveId: 'wechsel', step: freshStep() }] }
    expect(lockedObjective(row, 'wechsel')).toBe(true)
  })

  function explanationPath(): SavedPath {
    const content = structuredClone(example) as unknown as ReturnType<typeof normalizePath>
    content.schemaVersion = 3
    const goal = content.chapters[0]!.objectives[0]!
    const written = content.chapters[1]!.objectives[0]!.checks[0]!.written!
    for (const check of goal.checks) { check.task = { kind: 'long_text' }; check.written = written }
    delete goal.reviewChecks
    delete content.chapters[1]!.objectives[0]!.checks[0]!.written
    return { content: normalizePath(content), progress: freshProgress() }
  }
  const met = (row: SavedPath) => row.content.chapters[0]!.objectives[0]!.checks[0]!.written!.criteria.map(c => c.id)

  it('requires own words in the self-check, the chapter test and the later review', () => {
    const row = explanationPath()
    row.progress = advance(row)
    row.progress = gradeLocal(row, { kind: 'text', value: '6' })
    row.progress = advance(row)
    expect(row.progress.mode).toBe('written')
    row.progress = startSelfRating({ ...row, progress: { ...row.progress, prose: 'Eigene Erklärung' } })
    row.progress = rateSelf(reload(row), met(row))
    expect(row.progress.passed).toEqual(['anteil'])

    row.progress = startChapterTest(row)
    const id = chapterTestPosition(row).activity!.id
    expect(gradeChapterTest(row, { kind: 'text', value: 'x' })).toBe(row.progress)
    row.progress = editChapterTest(row, { draft: { kind: 'text', value: 'Noch einmal erklärt' } }, id)
    row.progress = startChapterRating(row, id)
    row.progress = rateChapterCase(reload(row), met(row))
    row.progress = nextChapterCase(reload(row))
    expect(row.progress.completedChapters).toEqual(['grundwert'])

    row.progress = startReview(row, '2100-01-01')
    row.progress = { ...row.progress, reviewSession: { ...row.progress.reviewSession!, draft: { kind: 'text', value: 'Später erklärt' } } }
    expect(gradeReview(row, row.progress.reviewSession!.draft, false, '2100-01-01')).toBe(row.progress)
    row.progress = startReviewRating(row)
    row.progress = gradeReview(reload(row), row.progress.reviewSession!.draft, false, '2100-01-01', met(row))
    expect(row.progress.reviews![0]).toMatchObject({ lastResult: 'independent', successes: 1 })
    reload(row)
  })

  it('keeps schema 3 through an export', () => {
    const content = explanationPath().content
    expect(content.schemaVersion).toBe(3)
    const json = backupJson({ decks: [], learningPaths: [{ content, progress: freshProgress() }] } as unknown as Parameters<typeof backupJson>[0])
    expect(JSON.parse(json).learningPaths[0].content.schemaVersion).toBe(3)
  })
})

describe('mastery practice', () => {
  const answer = (row: SavedPath) => {
    const task = position(row).activity!.task
    if (task.kind === 'cloze') return { kind: 'fields' as const, values: Object.fromEntries(task.gaps.map(g => [g.id, g.answer])) }
    if (task.kind === 'calculation' && task.answer.kind === 'number') return { kind: 'text' as const, value: task.answer.value }
    throw new Error('unexpected task')
  }
  it('repeats a revealed practice case until it is solved without the solution, across reloads', () => {
    const row: SavedPath = { content: normalizePath(rounds), progress: freshProgress() }
    row.progress = advance(row)
    const first = position(row).activity!.id
    row.progress = gradeLocal(row, { kind: 'fields', values: {} })
    row.progress = assist(row, 'solution')
    row.progress = reload(row).progress
    while (!row.progress.redoing) {
      row.progress = row.progress.outcome === 'next' ? advance(row) : gradeLocal(row, answer(row))
      row.progress = reload(row).progress
    }
    expect(position(row).activity!.id).toBe(first)
    row.progress = gradeLocal(row, { kind: 'fields', values: {} })
    row.progress = assist(row, 'solution')
    row.progress = advance(reload(row))
    expect(row.progress).toMatchObject({ phase: 'practice', redoing: true, missed: [first] })
    for (let i = 0; i < 2; i++) {
      row.progress = gradeLocal(row, answer(row))
      row.progress = advance(reload(row))
    }
    expect(row.progress.phase).toBe('check')
    expect(row.progress.missed).toBeUndefined()
    reload(row)
  })
  it('keeps lesson work across a topic switch and reload', () => {
    const row = start()
    const lessonWork = { shown: 2, opening: 'Vermutung', summary: 'Erklärt', confidence: 'partly' as const }
    row.progress = { ...row.progress, completedChapters: ['grundwert'], lessonWork }
    row.progress = switchObjective(row, 'wechsel')
    expect(row.progress.lessonWork).toBeUndefined()
    row.progress = switchObjective(reload(row), 'anteil')
    expect(row.progress.lessonWork).toEqual(lessonWork)
  })
})

it('keeps code and display formulas in one lesson part', () => {
  expect(lessonParts('Erster Absatz mit genügend Text, damit er für sich steht und nicht verbunden wird.\n\n```c\nint a;\n\nint b;\n```\n\n$$\nx\n\n+ 1\n$$')).toHaveLength(3)
})

describe('example steps, faded help and code runtimes', () => {
  it('keeps every authored field through import and export, and rejects given steps in checks', () => {
    const content = normalizePath(activeExample)
    const source = activeExample.chapters[0]!.objectives[0]! as unknown as typeof content.chapters[0]['objectives'][0]
    const goal = content.chapters[0]!.objectives[0]!
    expect(goal).toMatchObject({ exampleSteps: source.exampleSteps, checkpoint: source.checkpoint })
    expect(goal.practice.given).toEqual(source.practice.given)
    const json = backupJson({ decks: [], learningPaths: [{ content, progress: freshProgress() }] } as unknown as Parameters<typeof backupJson>[0])
    expect(JSON.parse(json).learningPaths[0].content).toEqual(content)
    goal.checks[0]!.given = { steps: ['x'] }
    expect(() => normalizePath(content)).toThrow('given')
  })

  it('does not lock later chapters behind a runtime that cannot start', () => {
    const row = start()
    expect(lockedObjective(row, 'wechsel')).toBe(true)
    row.progress.unavailableCode = ['anteil']
    expect(lockedObjective(reload(row), 'wechsel')).toBe(false)
  })

  it('never continues into a locked chapter while an earlier objective is open', () => {
    const content = normalizePath(rounds)
    const goal = content.chapters[0]!.objectives[0]!
    const later = normalizePath(example)
    content.chapters.push(later.chapters[0]!)
    content.chapters[0]!.objectives.push(later.chapters[1]!.objectives[0]!)
    const row: SavedPath = { content, progress: freshProgress() }
    row.progress = advance(row)
    row.progress = gradeLocal(row, { kind: 'fields', values: {} })
    expect(goal.id).toBe('aenderung')
    row.progress = switchObjective(row, 'wechsel')
    row.progress = advance(row)
    row.progress = gradeLocal(row, { kind: 'fields', values: { basis: '50', prozent: '20' } })
    row.progress = advance(row)
    row.progress = gradeLocal(row, { kind: 'fields', values: { basis: '80', prozent: '25' } })
    expect(row.progress.passed).toEqual(['wechsel'])
    expect(position(row).goal?.id).toBe('aenderung')
  })

  it('clears a practice gap once a check of that skill is solved', () => {
    const row: SavedPath = { content: normalizePath(rounds), progress: freshProgress() }
    const goal = row.content.chapters[0]!.objectives[0]!
    goal.practice.skillGroup = goal.checks[0]!.skillGroup = 'base'
    row.progress = advance(row)
    row.progress = gradeLocal(row, { kind: 'fields', values: {} })
    expect(row.progress.gaps).toEqual([{ objectiveId: goal.id, group: 'base', practice: true }])
    row.progress = reload(row).progress
    row.progress = recordAttempt(row.progress, goal, goal.checks[0]!, { activityId: goal.checks[0]!.id, verdict: 'correct', assisted: false }, 'check')
    expect(row.progress.gaps).toEqual([])
  })
})

describe('review findings', () => {
  it('counts a lesson read ahead of its chapter case, across reloads', () => {
    const content = normalizePath(example)
    content.chapters[0]!.objectives.push(content.chapters[1]!.objectives[0]!)
    content.chapters.pop()
    const row: SavedPath = { content, progress: { ...freshProgress(), passed: ['anteil', 'wechsel'], completedChapters: [] } }
    row.progress = startChapterTest(row, '2100-01-01', () => 0.99)
    row.progress = revisitCompleted(row, 'wechsel', undefined, '2100-01-01')
    row.progress = gradeChapterTest(reload(row), solve(row))
    row.progress = nextChapterCase(reload(row))
    expect(row.progress.chapterTest).toMatchObject({ assisted: true, queue: ['wechsel'] })
  })
  it('never offers an explanation as a locally graded correction', () => {
    const row = start()
    const goal = row.content.chapters[0]!.objectives[0]!
    goal.checks[0]!.task = { kind: 'long_text' }
    row.progress.gaps = [{ objectiveId: goal.id, group: goal.checks[0]!.id }]
    expect(correctionCases(goal, row.progress)).toEqual([])
  })
})

it('moves a review due today to tomorrow instead of counting it as assisted', () => {
  const row = firstPassed()
  row.progress.reviews![0]!.dueDate = '2100-01-01'
  const before = row.progress.reviews![0]!
  row.progress = startChapterTest(row, '2100-01-01')
  row.progress = gradeChapterTest(row, solve(row), false, '2100-01-01')
  expect(row.progress.reviews![0]).toMatchObject({ dueDate: '2100-01-02' })
  expect(row.progress.reviews![0]!.successes).toBe(before.successes)
  expect(dueObjectives(row, '2100-01-01')).toEqual([])
})

describe('after the first review', () => {
  const answer = (row: SavedPath) => {
    const task = position(row).activity!.task
    if (task.kind === 'cloze') return { kind: 'fields' as const, values: Object.fromEntries(task.gaps.map(g => [g.id, g.answer])) }
    if (task.kind === 'calculation' && task.answer.kind === 'number') return { kind: 'text' as const, value: task.answer.value }
    throw new Error('unexpected task')
  }
  it('keeps the confidence of a passed round for the comparison', () => {
    const row: SavedPath = { content: normalizePath(rounds), progress: freshProgress() }
    row.progress.lessonWork = { shown: 1, summary: 'x', confidence: 'sure' }
    row.progress = advance(row)
    while (!row.progress.passed.length) row.progress = row.progress.outcome === 'open' ? gradeLocal(row, answer(row)) : advance(row)
    expect(reload(row).progress.completedChecks![0]!.confidence).toBe('sure')
  })
  it('puts another exercise before repeating the one whose solution was just shown', () => {
    const row: SavedPath = { content: normalizePath(rounds), progress: freshProgress() }
    row.progress = advance(row)
    for (let i = 0; i < 2; i++) { row.progress = gradeLocal(row, answer(row)); row.progress = advance(row) }
    const last = position(row).activity!.id
    row.progress = gradeLocal(row, { kind: 'text', value: '-1' })
    row.progress = assist(row, 'solution')
    row.progress = advance(reload(row))
    expect(position(row).activity!.id).not.toBe(last)
    expect(row.progress).toMatchObject({ redoing: true, missed: [last] })
    row.progress = gradeLocal(row, answer(row))
    row.progress = advance(reload(row))
    expect(position(row).activity!.id).toBe(last)
    row.progress = gradeLocal(row, answer(row))
    expect(advance(reload(row)).phase).toBe('check')
  })
})

describe('older material and the shortcut', () => {
  it('asks an earlier objective again without letting its miss lock anything', () => {
    const row = start()
    row.progress = { ...row.progress, passed: ['anteil', 'wechsel'], completedChapters: ['grundwert'] }
    row.progress = startChapterTest(row, '2100-01-01', () => 0.99)
    expect(row.progress.chapterTest?.queue).toEqual(['wechsel', 'anteil'])
    row.progress = gradeChapterTest(row, solve(row), false, '2100-01-01')
    row.progress = nextChapterCase(reload(row), '2100-01-01')
    expect(chapterTestPosition(reload(row)).earlier).toBe(true)
    row.progress = gradeChapterTest(row, { kind: 'text', value: '-1' }, false, '2100-01-01')
    row.progress = nextChapterCase(reload(row), '2100-01-01')
    expect(row.progress.completedChapters).toEqual(['grundwert', 'bezugswechsel'])
  })
  it('offers the shortcut once and leads to the lesson after a failed round', () => {
    const row: SavedPath = { content: normalizePath(rounds), progress: freshProgress() }
    row.progress = skipToCheck(row)
    expect(reload(row).progress).toMatchObject({ phase: 'check', skipped: true })
    for (let i = 0; i < 5; i++) {
      row.progress = gradeLocal(row, { kind: 'fields', values: { basis: '1', prozent: '1' } })
      if (row.progress.outcome === 'retry' && i < 4) row.progress = advance(row)
      if (!position(row).activity) break
      row.progress = reload(row).progress
      if (position(row).activity!.task.kind !== 'cloze') break
    }
    while (row.progress.selfCheck && row.progress.selfCheck.answers.length < row.progress.selfCheck.queue.length) {
      if (row.progress.outcome === 'retry') row.progress = advance(row)
      row.progress = gradeLocal(row, position(row).activity!.task.kind === 'cloze' ? { kind: 'fields', values: { basis: '1', prozent: '1' } } : { kind: 'text', value: '-1' })
      row.progress = reload(row).progress
    }
    expect(advance(row)).toBe(row.progress)
    row.progress = relearnObjective(row)
    expect(row.progress.skipped).toBeUndefined()
    expect(skipToCheck(row)).toBe(row.progress)
  })
})
