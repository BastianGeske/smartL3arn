import { contactedToday, recordAttempt, recordContact } from './pathEvidence'
import { localPathResult, selfRated } from './pathFeedback'
import { explanationTask } from '../../shared/learning-paths.mjs'
import type { Objective, ObjectiveReview, PathAnswerResult, Progress, ReviewSession, SavedPath } from '../../shared/learning-paths.mjs'
import { parseNumeric } from '../../shared/tasks.mjs'
import { daysBetweenIsoDates, todayStr } from './dates'
import { scheduleCard } from './scheduling/fsrs'
import { evaluateResponse, fieldValue, initialResponse, responseError } from './tasks'
import type { StudyResponse, TaskDefinition } from './types'

function dueByDate(row: SavedPath, today: string) {
  const dates = new Map(row.progress.reviews?.map(r => [r.objectiveId, r.dueDate]))
  return row.progress.passed.map(id => ({ id, due: dates.get(id) ?? '' }))
    .filter(entry => entry.due <= today)
    .sort((a, b) => a.due.localeCompare(b.due))
}

export function dueObjectives(row: SavedPath, today = todayStr()) {
  return dueByDate(row, today).map(entry => entry.id)
}

function cases(goal: Objective) {
  return [...(goal.reviewChecks ?? []), ...goal.checks]
}

export function reviewPosition(row: SavedPath) {
  const session = row.progress.reviewSession
  const goal = session && row.content.chapters.flatMap(c => c.objectives).find(g => g.id === session.queue[0])
  const activity = goal && cases(goal).find(a => a.id === session!.activityId)
  return { session, goal, activity }
}

/** "Retained" needs independent successes on two separate later days; older confirmations stay. */
const REQUIRED_SUCCESSES = 2
function retentionAfter(record: ObjectiveReview, eligible: boolean, today: string): Partial<ObjectiveReview> {
  if (!eligible) return {}
  const successes = (record.successes ?? 0) + 1
  return { successes, ...(successes >= REQUIRED_SUCCESSES && { retention: 'confirmed', confirmedOn: today }) }
}

function withoutRating({ selfRating: _done, ...session }: ReviewSession): ReviewSession {
  return session
}

function replaceRecord(progress: Progress, record: ObjectiveReview) {
  return [...(progress.reviews ?? []).filter(r => r.objectiveId !== record.objectiveId), record]
}

export function revisitCompleted(row: SavedPath, objectiveId: string, checkId?: string, today = todayStr()): Progress {
  const progress = row.progress
  if (!progress.passed.includes(objectiveId)) return progress
  const session = progress.reviewSession
  let next = recordContact(progress, objectiveId, checkId ? 'practice' : 'lesson', today)
  if (session?.queue[0] === objectiveId && session.outcome === 'open' && !session.assisted) {
    next = { ...next, reviewSession: { ...session, assisted: true } }
  }
  const test = progress.chapterTest
  if (test?.queue[0] === objectiveId) {
    if (!test.result && !test.assisted) next = { ...next, chapterTest: { ...test, assisted: true } }
  } else if (test?.queue.includes(objectiveId) && !test.consulted?.includes(objectiveId)) {
    next = { ...next, chapterTest: { ...test, consulted: [...(test.consulted ?? []), objectiveId] } }
  }
  const goal = row.content.chapters.flatMap(c => c.objectives).find(g => g.id === objectiveId)
  if (!checkId || !goal?.checks.some(check => check.id === checkId)) return next
  const record = next.reviews?.find(r => r.objectiveId === objectiveId) ?? { objectiveId, dueDate: today, seen: [] }
  if (record.seen.at(-1) === checkId) return next
  return { ...next, reviews: replaceRecord(next, { ...record, seen: [...record.seen.filter(id => id !== checkId), checkId] }) }
}

function openCase(row: SavedPath, queue: string[], retry: boolean, today: string): Progress {
  const progress = row.progress
  if (!queue.length) {
    const { reviewSession: _finished, ...lesson } = progress
    return lesson
  }
  const goal = row.content.chapters.flatMap(c => c.objectives).find(g => g.id === queue[0])!
  const record = progress.reviews?.find(r => r.objectiveId === goal.id) ??
    { objectiveId: goal.id, dueDate: today, seen: [] }
  // Keep reserved cases for delayed attempts when correcting a miss in the same session.
  const pool = retry ? goal.checks.filter(a => a.id !== progress.reviewSession?.activityId) : cases(goal)
  // Target unresolved skill groups first, then prefer unseen cases and rotate by last exposure.
  const gaps = new Set(progress.gaps?.filter(g => g.objectiveId === goal.id).map(g => g.group))
  const activity = pool.sort((a, b) => Number(gaps.has(b.skillGroup ?? b.id)) - Number(gaps.has(a.skillGroup ?? a.id))
    || record.seen.indexOf(a.id) - record.seen.indexOf(b.id))[0]!
  const caseType = record.seen.includes(activity.id) ? 'repeat' :
    record.exposureKnown || goal.reviewChecks?.some(a => a.id === activity.id) ? 'new' : 'lesson'
  const seen = [...record.seen.filter(id => id !== activity.id), activity.id]
  return { ...progress, reviews: replaceRecord(progress, { ...record, seen }), reviewSession: {
    queue, activityId: activity.id, caseType, assisted: contactedToday(progress, goal.id, today), retry, outcome: 'open',
    draft: activity.task.kind === 'ordering' ? { kind: 'order', ids: [] } : initialResponse(activity.task)
  } }
}

export function startReview(row: SavedPath, today = todayStr()) {
  if (row.progress.reviewSession) return row.progress
  const chapterOf = new Map(row.content.chapters.flatMap(chapter =>
    chapter.objectives.map(goal => [goal.id, chapter.id] as const)))
  const contrastOf = new Map(row.content.chapters.flatMap(c => c.objectives.map(g => [g.id, g.contrastGroup] as const)))
  const remaining = dueByDate(row, today)
  const queue: string[] = []
  const selectedChapters = new Set<string | undefined>()
  while (queue.length < 3 && remaining.length) {
    const earliest = remaining[0]!.due
    const previousChapter = chapterOf.get(queue.at(-1) ?? '')
    const newChapter = remaining.findIndex(({ id, due }) => due === earliest && !selectedChapters.has(chapterOf.get(id)))
    const differentChapter = remaining.findIndex(({ id, due }) => due === earliest && chapterOf.get(id) !== previousChapter)
    const contrast = contrastOf.get(queue.at(-1) ?? '')
    const related = contrast ? remaining.findIndex(({ id, due }) => due === earliest && contrastOf.get(id) === contrast) : -1
    const [selected] = remaining.splice(related >= 0 ? related : newChapter >= 0 ? newChapter : Math.max(0, differentChapter), 1)
    queue.push(selected!.id)
    selectedChapters.add(chapterOf.get(selected!.id))
  }
  return queue.length ? openCase(row, queue, false, today) : row.progress
}

export function nextReview(row: SavedPath, retry = false, today = todayStr()) {
  const session = row.progress.reviewSession
  if (!session || session.outcome === 'open' || (retry && (session.retry || session.outcome !== 'incorrect' && !session.assisted))) return row.progress
  return openCase(row, retry ? session.queue : session.queue.slice(1), retry, today)
}

export function reviewAnswerError(task: TaskDefinition, value: StudyResponse) {
  const invalid = responseError(task, value)
  if (invalid) return invalid
  if (value.kind === 'selection' && !value.ids.length || value.kind === 'boolean' && value.value === null ||
      task.kind === 'ordering' && (value.kind !== 'order' || value.ids.length !== task.items.length)) return 'path.answerFirst'
  if (value.kind === 'fields') {
    const fields = task.kind === 'matching' ? task.pairs : task.kind === 'cloze' ? task.gaps : []
    if (fields.some(f => !fieldValue(value.values, f.id).trim())) return 'path.answerFirst'
    if (task.kind === 'cloze' && task.gaps.some(g => g.kind === 'number' && !parseNumeric(fieldValue(value.values, g.id)))) return 'task.invalidMath'
  }
  return null
}

export function startReviewRating(row: SavedPath): Progress {
  const { session, activity } = reviewPosition(row)
  if (!session || session.outcome !== 'open' || session.selfRating !== undefined || !activity || !explanationTask(activity.task)
    || session.draft.kind !== 'text' || !session.draft.value.trim()) return row.progress
  return { ...row.progress, reviewSession: { ...session, selfRating: session.draft.value } }
}

export function gradeReview(row: SavedPath, value: StudyResponse, reveal = false, today = todayStr(), met?: string[]): Progress {
  const { session, goal, activity } = reviewPosition(row)
  const p = row.progress
  const explanation = !!activity && explanationTask(activity.task)
  const rating = explanation && !reveal
  if (!session || session.outcome !== 'open' || !activity || !goal || (rating ? session.selfRating === undefined || !met : !reveal && reviewAnswerError(activity.task, value))) return p
  const correct = !reveal && (rating ? selfRated(activity, session.selfRating!, met!, false).verdict === 'correct'
    : evaluateResponse(activity, value)?.verdict === 'correct')
  const assisted = reveal || session.assisted || contactedToday(p, goal.id, today)
  const record = p.reviews!.find(r => r.objectiveId === goal.id)!
  const eligible = goal.requiredEvidence !== 'code' && correct && !assisted && !!record.learnedOn && record.learnedOn < today
    && (!record.lastReview || record.lastReview < today)
  const result = rating ? selfRated(activity, session.selfRating!, met!, assisted)
    : explanation ? { activityId: activity.id, verdict: 'revealed' as const, assisted: true, prose: session.draft.kind === 'text' ? session.draft.value : '' }
    : localPathResult(activity, value, assisted, reveal)
  const attempt = recordAttempt(p, goal, activity, result, 'review', today, eligible && !session.retry)
  const updated: Progress = { ...recordContact(attempt, goal.id, reveal ? 'solution' : 'feedback', today), reviewSession: { ...withoutRating(session), draft: value, assisted, outcome: correct ? 'correct' : 'incorrect',
    ...(reveal && { revealed: true as const }) } }
  if (session.retry) return updated
  const previous = record.lastReview ?? record.learnedOn
  const { dueDate, lastReview, stability, difficulty, repetitions } = scheduleCard(record, eligible ? 2 : 0, today)
  updated.reviews = replaceRecord(p, { ...record, dueDate, lastReview,
    stability: assisted && record.stability ? Math.min(record.stability, stability) : stability, difficulty, repetitions,
    ...(!record.learnedOn && { learnedOn: today }),
    ...retentionAfter(record, eligible, today),
    ...((!correct || assisted) && { retention: 'reinforce' as const, successes: 0 }),
    ...(previous && { gapDays: Math.max(0, daysBetweenIsoDates(previous, today)) }),
    lastCase: session.caseType, lastResult: assisted ? 'assisted' : correct ? 'independent' : 'missed' })
  return updated
}

export function gradeCodingReview(row: SavedPath, result: PathAnswerResult, today = todayStr()): Progress {
  const { session, goal, activity } = reviewPosition(row)
  if (!session || session.outcome !== 'open' || !activity?.coding || !goal || result.activityId !== activity.id || !result.code) return row.progress
  const correct = result.verdict === 'correct'
  const reviewAssisted = result.assisted || session.assisted || contactedToday(row.progress, goal.id, today)
  const record = row.progress.reviews!.find(r => r.objectiveId === goal.id)!
  const eligible = correct && !reviewAssisted && !!record.learnedOn && record.learnedOn < today && (!record.lastReview || record.lastReview < today)
  const attempted = recordAttempt(row.progress, goal, activity, result, 'review', today, eligible && !session.retry)
  const updated = { ...attempted, reviewSession: { ...session, assisted: reviewAssisted, outcome: correct ? 'correct' as const : 'incorrect' as const } }
  if (session.retry) return updated
  const scheduled = scheduleCard(record, eligible ? 2 : 0, today)
  updated.reviews = replaceRecord(updated, { ...record, dueDate: scheduled.dueDate, lastReview: scheduled.lastReview,
    stability: scheduled.stability, difficulty: scheduled.difficulty, repetitions: scheduled.repetitions,
    ...(!record.learnedOn && { learnedOn: today }),
    ...(eligible ? retentionAfter(record, eligible, today) : { retention: 'reinforce' as const, ...((!correct || reviewAssisted) && { successes: 0 }) }),
    lastCase: session.caseType, lastResult: reviewAssisted ? 'assisted' : correct ? 'independent' : 'missed' })
  return updated
}
