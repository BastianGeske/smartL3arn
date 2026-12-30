import { explanationTask, recognitionTask, type Chapter, type ChapterTest, type Objective, type Progress, type SavedPath } from '../../shared/learning-paths.mjs'
import { contactedToday, recordAttempt, recordContact } from './pathEvidence'
import { localPathResult, selfRated } from './pathFeedback'
import { reviewAnswerError } from './pathReview'
import { initialResponse } from './tasks'
import { addDaysToIsoDate, todayStr } from './dates'
import type { StudyResponse } from './types'

/** Code evidence written without a local runtime needs the AI, so it must never lock later chapters. */
const blocks = (progress: Progress, goal: Objective) => !(goal.requiredEvidence === 'code' && !goal.checks.some(a => a.coding))
  && !progress.unavailableCode?.includes(goal.id)
/** Own code was already demonstrated when the objective was passed. */
const testable = (goal: Objective) => goal.requiredEvidence !== 'code' && goal.checks.some(a => !a.coding)

const chapterDone = (progress: Progress, chapter: Chapter) => !!progress.completedChapters?.includes(chapter.id)
  || chapter.objectives.every(g => progress.passed.includes(g.id) || !blocks(progress, g))
  && !chapter.objectives.some(g => testable(g) && (progress.passed.includes(g.id) || blocks(progress, g)))

export function lockedChapters({ content, progress }: SavedPath): Set<string> {
  const open = content.chapters.findIndex(chapter => !chapterDone(progress, chapter))
  return new Set(open < 0 ? [] : content.chapters.slice(open + 1).map(chapter => chapter.id))
}

export function lockedObjective(row: SavedPath, objectiveId: string | undefined): boolean {
  const p = row.progress
  if (!objectiveId || p.passed.includes(objectiveId)) return false
  // Work started before the gate existed stays reachable.
  if (p.pausedObjectives?.some(entry => entry.objectiveId === objectiveId && (entry.step.phase !== 'lesson' || entry.step.seenChecks))) return false
  const current = p.activeObjectiveId ?? row.content.chapters.flatMap(c => c.objectives).find(g => !p.passed.includes(g.id))?.id
  if (current === objectiveId && (p.phase !== 'lesson' || p.seenChecks)) return false
  const locked = lockedChapters(row)
  return row.content.chapters.some(c => locked.has(c.id) && c.objectives.some(g => g.id === objectiveId))
}

/** The first unfinished chapter, once every objective that can block it has been passed. */
export function pendingChapterTest({ content, progress }: SavedPath): Chapter | undefined {
  const chapter = content.chapters.find(c => !chapterDone(progress, c))
  return chapter?.objectives.every(g => progress.passed.includes(g.id) || !blocks(progress, g)) ? chapter : undefined
}

export function chapterTestPosition(row: SavedPath) {
  const test = row.progress.chapterTest
  const chapter = test && row.content.chapters.find(c => c.id === test.chapterId)
  const goal = test && row.content.chapters.flatMap(c => c.objectives).find(g => g.id === test.queue[0])
  const earlier = !!goal && !chapter?.objectives.includes(goal)
  return { test, chapter, goal, earlier, activity: goal?.checks.find(a => a.id === test!.activityId) }
}

/** Unused cases first, then the longest unused one. Produced answers win over recognition. */
function openCase(row: SavedPath, chapterId: string, queue: string[], total: number, today: string, previous?: string): Progress {
  const p = row.progress
  const goal = row.content.chapters.flatMap(c => c.objectives).find(g => g.id === queue[0])!
  const record = p.reviews?.find(r => r.objectiveId === goal.id) ?? { objectiveId: goal.id, dueDate: today, seen: [] }
  const activity = goal.checks.filter(a => !a.coding && a.id !== previous)
    .sort((a, b) => Number(recognitionTask(a.task)) - Number(recognitionTask(b.task))
      || record.seen.indexOf(a.id) - record.seen.indexOf(b.id))[0]
    ?? goal.checks.find(a => !a.coding)!
  const consulted = p.chapterTest?.consulted ?? []
  const later = consulted.filter(id => id !== goal.id)
  return { ...p,
    reviews: [...(p.reviews ?? []).filter(r => r.objectiveId !== goal.id),
      { ...record, seen: [...record.seen.filter(id => id !== activity.id), activity.id] }],
    chapterTest: { chapterId, queue, total, activityId: activity.id,
      ...(consulted.includes(goal.id) && { assisted: true as const }), ...(later.length && { consulted: later }),
      draft: activity.task.kind === 'ordering' ? { kind: 'order', ids: [] } : initialResponse(activity.task) } }
}

/** Up to two earlier objectives, related ones first, then the longest unseen. Reviews due today stay untouched. */
function olderObjectives({ content, progress }: SavedPath, chapter: Chapter, today: string): string[] {
  const related = new Set(chapter.objectives.map(g => g.contrastGroup).filter(Boolean))
  const record = (id: string) => progress.reviews?.find(r => r.objectiveId === id)
  const last = (id: string) => record(id)?.lastReview ?? record(id)?.learnedOn ?? ''
  return content.chapters.slice(0, content.chapters.indexOf(chapter)).flatMap(c => c.objectives)
    .filter(g => testable(g) && progress.passed.includes(g.id) && !(record(g.id) && record(g.id)!.dueDate <= today))
    .sort((a, b) => Number(related.has(b.contrastGroup)) - Number(related.has(a.contrastGroup)) || last(a.id).localeCompare(last(b.id)))
    .slice(0, 2).map(g => g.id)
}

export function startChapterTest(row: SavedPath, today = todayStr(), random = Math.random): Progress {
  const chapter = pendingChapterTest(row)
  if (!chapter || row.progress.chapterTest) return row.progress
  const queue = chapter.objectives.filter(g => testable(g) && row.progress.passed.includes(g.id)).map(g => g.id)
  if (!queue.length) return row.progress
  queue.push(...olderObjectives(row, chapter, today))
  for (let i = queue.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [queue[i], queue[j]] = [queue[j]!, queue[i]!]
  }
  const { lastPass: _shown, ...progress } = row.progress
  return openCase({ ...row, progress }, chapter.id, queue, queue.length, today)
}

export function editChapterTest(row: SavedPath, patch: Partial<Pick<ChapterTest, 'draft' | 'recall'>>, activityId: string): Progress {
  const test = row.progress.chapterTest
  if (!test || test.result || test.activityId !== activityId) return row.progress
  return { ...row.progress, chapterTest: { ...test, ...patch } }
}

/** A case seen today would count a review due today as assisted, so that review moves to tomorrow. */
function postponeDue(progress: Progress, objectiveId: string, today: string): Progress {
  return { ...progress, reviews: progress.reviews?.map(r => r.objectiveId === objectiveId && r.dueDate <= today
    ? { ...r, dueDate: addDaysToIsoDate(today, 1) } : r) }
}

/** Chapter evidence never touches FSRS or retention; those belong to delayed reviews. */
export function gradeChapterTest(row: SavedPath, answer: StudyResponse, reveal = false, today = todayStr()): Progress {
  const { test, goal, activity } = chapterTestPosition(row)
  if (!test || test.result || !goal || !activity || (!reveal && (explanationTask(activity.task) || reviewAnswerError(activity.task, answer)))) return row.progress
  const result = localPathResult(activity, answer, test.assisted, reveal)
  const next = recordAttempt(row.progress, goal, activity, result, 'check', today, !contactedToday(row.progress, goal.id, today))
  return { ...postponeDue(recordContact(next, goal.id, reveal ? 'solution' : 'feedback', today), goal.id, today), chapterTest: { ...test, draft: answer, result } }
}

export function startChapterRating(row: SavedPath, activityId: string): Progress {
  const { test, activity } = chapterTestPosition(row)
  if (!test || test.result || test.selfRating !== undefined || !activity || activity.id !== activityId || !explanationTask(activity.task)
    || test.draft.kind !== 'text' || !test.draft.value.trim()) return row.progress
  return { ...row.progress, chapterTest: { ...test, selfRating: test.draft.value } }
}

export function rateChapterCase(row: SavedPath, met: string[], today = todayStr()): Progress {
  const { test, goal, activity } = chapterTestPosition(row)
  if (!test || test.result || test.selfRating === undefined || !goal || !activity?.written) return row.progress
  const result = selfRated(activity, test.selfRating, met, !!test.assisted)
  const next = recordAttempt(row.progress, goal, activity, result, 'check', today, !contactedToday(row.progress, goal.id, today))
  const { selfRating: _rated, ...rest } = test
  return { ...postponeDue(recordContact(next, goal.id, 'feedback', today), goal.id, today), chapterTest: { ...rest, result } }
}

/** A correct case leaves the queue; a miss returns at the end with another case. */
export function nextChapterCase(row: SavedPath, today = todayStr()): Progress {
  const { test, earlier } = chapterTestPosition(row)
  if (!test?.result) return row.progress
  // A miss on older material is recorded as a gap but does not hold back the next chapter.
  const passed = earlier || test.result.verdict === 'correct' && !test.result.assisted
  const queue = passed ? test.queue.slice(1) : [...test.queue.slice(1), test.queue[0]!]
  if (queue.length) return openCase(row, test.chapterId, queue, test.total, today, queue[0] === test.queue[0] ? test.activityId : undefined)
  const { chapterTest: _done, ...progress } = row.progress
  const completedChapters = [...(progress.completedChapters ?? []), test.chapterId]
  // Continue with the first open objective behind the finished chapter.
  const goals = row.content.chapters.flatMap(c => c.objectives)
  const current = goals.find(g => g.id === progress.activeObjectiveId) ?? goals.find(g => !progress.passed.includes(g.id))
  return { ...progress, completedChapters, ...(current && { activeObjectiveId: current.id }) }
}

/** The first objective that can be worked on now. */
export function firstOpenObjective(row: SavedPath): Objective | undefined {
  return row.content.chapters.flatMap(c => c.objectives).find(g => !row.progress.passed.includes(g.id) && !lockedObjective(row, g.id))
}
