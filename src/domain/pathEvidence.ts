import { explanationTask, type Activity, type Objective, type PathAnswerResult, type Progress } from '../../shared/learning-paths.mjs'
import { todayStr } from './dates'

export function recordContact(p: Progress, objectiveId: string, kind: NonNullable<Progress['contacts']>[number]['kind'], day = todayStr()): Progress {
  return { ...p, contacts: [...(p.contacts ?? []).filter(c => c.objectiveId !== objectiveId), { objectiveId, kind, day, at: Date.now() }] }
}
export function contactedToday(p: Progress, objectiveId: string, day = todayStr()) {
  // A future contact (clock or timezone change) is conservative evidence of contamination too.
  return !!p.contacts?.some(c => c.objectiveId === objectiveId && c.day >= day)
}
export function recordAttempt(p: Progress, goal: Objective, activity: Activity, result: PathAnswerResult,
  phase: 'practice' | 'check' | 'review', day = todayStr(), clearGap = false): Progress {
  const next = { ...p, attempts: [...(p.attempts ?? []), { objectiveId: goal.id, at: Date.now(), day, phase, attempt: p.attempt, result }] }
  const group = activity.skillGroup ?? activity.id
  const others = () => (p.gaps ?? []).filter(g => g.objectiveId !== goal.id || g.group !== group)
  if (phase === 'practice') {
    // Misses while learning steer later cases, but only for skill groups a check can prove again.
    // A hint is not a miss, and voluntary practice after passing changes nothing.
    const provable = !!activity.skillGroup && [...goal.checks, ...(goal.reviewChecks ?? [])].some(a => (a.skillGroup ?? a.id) === group)
    if (result.verdict !== 'correct' && provable && !p.passed.includes(goal.id) && !p.gaps?.some(g => g.objectiveId === goal.id && g.group === group)) {
      next.gaps = [...others(), { objectiveId: goal.id, group, practice: true }]
    }
  } else if (result.verdict !== 'correct' || result.assisted) {
    next.gaps = [...others(), { objectiveId: goal.id, group }]
  } else if (clearGap || p.gaps?.some(g => g.objectiveId === goal.id && g.group === group && g.practice)) {
    next.gaps = others()
  }
  return next
}
export function correctionCases(goal: Objective, p: Progress) {
  const groups = new Set(p.gaps?.filter(g => g.objectiveId === goal.id).map(g => g.group))
  const seen = p.reviews?.find(r => r.objectiveId === goal.id)?.seen ?? p.seenChecks ?? []
  return goal.checks.filter(a => !explanationTask(a.task) && groups.has(a.skillGroup ?? a.id))
    .sort((a, b) => seen.indexOf(a.id) - seen.indexOf(b.id))
}
