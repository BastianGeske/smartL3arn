import { afterEach, expect, it, vi } from 'vitest'
import example from '../../docs/coding-basics.example.json'
import legacy from '../../docs/learning-path.example.json'
import { freshProgress, normalizePath, normalizePaths, type CodingDraft, type SavedPath } from '../../shared/learning-paths.mjs'
import { codingFingerprint, normalizeCoding, type CodingRun } from '../../shared/coding.mjs'
import { advance, assist, attemptKey, gradeCoding, gradeLocal, position, retryCoding } from './learningPath'
import { codingEvidence, codingResult } from './codingProgress'
import { gradeCodingReview, startReview } from './pathReview'
afterEach(() => vi.useRealTimers())

function setup() {
  const row: SavedPath = { content: normalizePath(example), progress: freshProgress() }
  row.progress = advance(row)
  return row
}
function result(row: SavedPath, assisted = false) {
  const activity = position(row).activity!, task = activity.coding!
  const draft: CodingDraft = { activityId: activity.id, scope: 'practice', files: task.files, selected: Object.keys(task.files)[0]!, assisted, attempt: 0, fingerprint: JSON.stringify(task) }
  const run: CodingRun = { fingerprint: codingFingerprint(task, draft.files), runtime: 'coding-1', status: 'complete', diagnostics: '',
    tests: task.tests.map(t => ({ id: t.id, passed: true, actual: '', expected: '' })) }
  return { activity, draft, run, checked: codingResult(activity, draft, run)! }
}
it('imports schema 1 unchanged and roundtrips schema 2 coding tasks in all phases', () => {
  expect(normalizePath(legacy).schemaVersion).toBe(1)
  const row = setup()
  expect(row.content.schemaVersion).toBe(2)
  expect(row.content.chapters[0]!.objectives).toHaveLength(7)
  expect(normalizePaths([row])[0]).toEqual(row)
})
it('rejects coding tasks masquerading as schema 1, path traversal and executable tests', () => {
  expect(() => normalizePath({ ...example, schemaVersion: 1 })).toThrow()
  const task = setup().content.chapters[0]!.objectives[0]!.practice.coding!
  expect(() => normalizeCoding({ ...task, files: { '../main.c': 'x' } })).toThrow()
  expect(() => normalizeCoding({ ...task, tests: [{ id: 'unsafe', kind: 'script', code: 'steal()' }] })).toThrow()
})
it('does not accept stale code, a partial test set or failed runtime as an independent pass', () => {
  const row = setup(), { activity, draft, run } = result(row)
  expect(codingResult(activity, { ...draft, files: { 'main.c': 'changed' } }, run)).toBeUndefined()
  expect(codingResult(activity, draft, { ...run, status: 'timeout' })).toBeUndefined()
  expect(codingResult(activity, draft, { ...run, tests: run.tests.slice(1) })).toBeUndefined()
  expect(codingResult(activity, draft, { ...run, runtime: 'previous-runtime' })).toBeUndefined()
})
it('keeps comprehension separate and does not complete a coding task from its local fallback', () => {
  const row = setup()
  row.progress = gradeLocal(row, { kind: 'text', value: '5' })
  expect(row.progress.outcome).toBe('open')
  expect(row.progress.passed).toEqual([])
  expect(codingEvidence(row.progress, 'c')).toEqual({ understanding: true, supported: false, independent: false })
})
it('retains supported and independent attempts separately across a reload', () => {
  const row = setup()
  row.progress = gradeCoding(row, attemptKey(row), result(row, true).checked)
  expect(row.progress.outcome).toBe('next')
  row.progress = advance(row)
  row.progress = gradeCoding(row, attemptKey(row), result(row).checked)
  expect(row.progress.passed).toContain('c')
  const reloaded = normalizePaths([row])[0]!
  expect(codingEvidence(reloaded.progress, 'c')).toEqual({ understanding: false, supported: true, independent: true })
})
it('roundtrips a coding draft without changing whitespace or selection', () => {
  const row = setup(), { draft } = result(row)
  row.progress.codingDrafts = [{ ...draft, files: { 'main.c': '  // leading\n\t// tab\n' } }]
  expect(normalizePaths([row])[0]!.progress.codingDrafts).toEqual(row.progress.codingDrafts)
})
it('ignores stale submission tokens', () => {
  const row = setup()
  expect(gradeCoding(row, 'obsolete', result(row).checked)).toBe(row.progress)
})
it('counts help in the comprehension alternative as assistance until a new coding attempt', () => {
  const row = setup()
  row.progress = assist(row, 'hint')
  row.progress = gradeCoding(row, attemptKey(row), result(row).checked)
  expect(row.progress.attempts!.at(-1)!.result.assisted).toBe(true)
  row.progress = retryCoding(row)
  row.progress = gradeCoding(row, attemptKey(row), result(row).checked)
  expect(row.progress.attempts!.at(-1)!.result.assisted).toBe(false)
})
it('allows a new independent attempt on the same task after assistance without erasing history', () => {
  const row = setup(), id = position(row).activity!.id
  row.progress = gradeCoding(row, attemptKey(row), result(row, true).checked)
  row.progress = retryCoding(row)
  expect(position(row).activity!.id).toBe(id)
  row.progress = gradeCoding(row, attemptKey(row), result(row).checked)
  expect(row.progress.attempts).toHaveLength(2)
  expect(codingEvidence(row.progress, 'c')).toEqual({ understanding: false, supported: true, independent: true })
  expect(normalizePaths([row])[0]!.progress.attempts).toHaveLength(2)
})
it('records and schedules genuinely tested code in a delayed review', () => {
  vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-01-01T10:00:00Z'))
  const row = setup()
  row.progress = gradeCoding(row, attemptKey(row), result(row).checked)
  row.progress = advance(row)
  row.progress = gradeCoding(row, attemptKey(row), result(row).checked)
  row.progress.reviews![0]!.learnedOn = '2026-01-01'; row.progress.reviews![0]!.dueDate = '2026-01-02'
  row.progress = startReview(row, '2026-01-03')
  const id = row.progress.reviewSession!.activityId
  const activity = row.content.chapters[0]!.objectives[0]!.reviewChecks!.find(a => a.id === id)!
  row.progress = gradeCodingReview(row, { activityId: id, verdict: 'correct', assisted: false,
    code: { files: activity.coding!.files, passed: true, runtime: 'coding-1', fingerprint: codingFingerprint(activity.coding!, activity.coding!.files) } }, '2026-01-03')
  expect(row.progress.reviews![0]).toMatchObject({ successes: 1 })
  expect(normalizePaths([row])[0]!.progress.attempts!.at(-1)!.phase).toBe('review')
})
