import { generateTask, substituteParameters } from './generation.mjs'
import { normalizeTask } from './tasks.mjs'
import { criterionResults } from './rubric.mjs'
import { codingFingerprint, normalizeCoding, normalizeCodingFiles } from './coding.mjs'

function expect(condition, field) {
  if (!condition) throw new Error('Invalid learning path · ' + field)
}
function object(v, field) {
  expect(v && typeof v === 'object' && !Array.isArray(v), field)
  return v
}
function string(v, field, max = 4000, empty = false) {
  expect(typeof v === 'string' && (empty || v.trim()) && v.length <= max, field)
  return v
}
function list(v, field, min, max) {
  expect(Array.isArray(v) && v.length >= min && v.length <= max, field)
  return v
}
function members(values, allowed, field, min = 0, max = allowed.length) {
  list(values, field, min, max)
  expect(new Set(values).size === values.length && values.every(id => allowed.includes(id)), field)
  return [...values]
}
function number(v, field, min = 0) {
  expect(Number.isSafeInteger(v) && v >= min && v <= 1000000000, field)
  return v
}
function validDay(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && new Date(value).toJSON()?.slice(0, 10) === value
}
function choice(v, field, values) {
  expect(values.includes(v), field)
  return v
}
function id(v, seen, field) {
  expect(typeof v === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(v) && !['__proto__', 'prototype', 'constructor'].includes(v) && !seen.has(v), field)
  seen.add(v)
  return v
}
function written(v) {
  object(v, 'written')
  const seen = new Set()
  const result = { question: string(v.question, 'written.question'), reference: string(v.reference, 'written.reference'),
    criteria: list(v.criteria, 'criteria', 1, 8).map(c => ({
      id: id(c?.id, seen, 'criterion.id'), description: string(c.description, 'criterion.description', 480)
    })) }
  if (v.practiceOnly !== undefined) {
    expect(typeof v.practiceOnly === 'boolean', 'written.practiceOnly')
    result.practiceOnly = v.practiceOnly
  }
  if (v.language !== undefined) result.language = string(v.language, 'written.language', 80)
  expect(v.language === undefined || v.input === 'code', 'code language')
  if (v.input !== undefined) result.input = choice(v.input, 'written.input', ['text', 'code', 'formula'])
  for (const key of ['paraphrase', 'partial', 'misconception']) result[key] = string(v[key], key, 1000)
  expect(new Set([result.paraphrase, result.partial, result.misconception]).size === 3, 'written.examples')
  return result
}
// Recognition tasks never count as new evidence; schema 3 keeps them for guided practice only.
export const recognitionTask = task => ['single_choice', 'multiple_choice', 'true_false', 'matching'].includes(task.kind)
/** A check that can only be answered in own words. */
export const explanationTask = task => task.kind === 'long_text'
function activity(v, seen, check, explain = false) {
  object(v, 'activity')
  let question = string(v.question, 'question')
  let task = normalizeTask(v.task, question)
  let parameters
  if (task.generation) {
    const generated = generateTask(task, question, 1)
    question = generated.front; task = generated.task; parameters = generated.parameters
  }
  const explanation = explain && explanationTask(task) && v.written && v.written.input !== 'code' && !v.written.practiceOnly
  expect(explanation || !['short_text', 'long_text'].includes(task.kind) && task.answer?.kind !== 'formula', 'local task')
  expect(!check || task.kind !== 'true_false', 'independent check')
  const result = { id: id(v.id, seen, 'activity.id'), question, task, hint: string(v.hint, 'hint'),
    solution: string(v.solution, 'solution'), feedback: string(v.feedback, 'feedback') }
  if (parameters) for (const field of ['hint', 'solution', 'feedback']) result[field] = substituteParameters(result[field], parameters)
  if (v.skillGroup !== undefined) result.skillGroup = string(v.skillGroup, 'skillGroup', 80)
  if (v.given !== undefined) {
    expect(!check, 'given belongs to practice')
    const given = object(v.given, 'given')
    result.given = { steps: list(given.steps, 'given.steps', 1, 10).map(step => string(step, 'given.step', 2000)),
      ...(given.flawed === true && { flawed: true }) }
  }
  if (v.coding !== undefined) {
    expect(v.written === undefined, 'coding and written variants are separate activities')
    result.coding = normalizeCoding(v.coding)
  }
  if (v.written !== undefined) {
    expect(check, 'written check')
    result.written = written(v.written)
  }
  return result
}
export function missingSource(v) {
  if (v?.format !== 'smartL3arn.needsSource') return null
  expect(v.schemaVersion === 1, 'schemaVersion')
  return list(v.missing, 'missing', 1, 40).map(item => string(item, 'missing', 1000))
}
export function normalizePath(v) {
  object(v, 'content')
  expect(v.format === 'smartL3arn.learningPath' && [1, 2, 3].includes(v.schemaVersion), 'format / schemaVersion')
  const seen = new Set(), objectives = new Set()
  const chapters = list(v.chapters, 'chapters', 1, 40).map(c => ({
    id: id(c?.id, seen, 'chapter.id'), title: string(c.title, 'chapter.title', 160),
    objectives: list(c.objectives, 'objectives', 1, 12).map(o => {
      const objectiveId = id(o?.id, seen, 'objective.id')
      objectives.add(objectiveId)
      const practice = activity(o.practice, seen, false)
      const checks = list(o.checks, 'checks', 2, 8).map(a => activity(a, seen, true, v.schemaVersion === 3))
      const practiceExtras = o.practiceExtras === undefined ? undefined :
        list(o.practiceExtras, 'practiceExtras', 2, 5).map(a => activity(a, seen, false))
      const selfCheckSize = o.selfCheckSize === undefined ? undefined : number(o.selfCheckSize, 'selfCheckSize', 3)
      expect(Boolean(practiceExtras) === (selfCheckSize !== undefined), 'practiceExtras and selfCheckSize')
      expect(selfCheckSize === undefined || selfCheckSize <= 6 && checks.length >= selfCheckSize + 2, 'selfCheckSize / reserve checks')
      if (o.requiredEvidence !== undefined) {
        expect(o.requiredEvidence === 'code', 'requiredEvidence')
        expect(checks.every(a => a.coding || a.written?.input === 'code' && a.written.language), 'code evidence checks')
      }
      const reviewChecks = o.reviewChecks === undefined ? undefined : list(o.reviewChecks, 'reviewChecks', 1, 3).map(a => {
        expect(a && a.written === undefined, 'reviewChecks.local')
        return activity(a, seen, true)
      })
      if (o.requiredEvidence === 'code' && [practice, ...(practiceExtras ?? []), ...checks, ...(reviewChecks ?? [])].some(a => a.coding)) {
        expect(checks.every(a => a.coding) && (reviewChecks ?? []).every(a => a.coding), 'executable code evidence checks')
      }
      const opening = o.opening === undefined ? undefined : {
        question: string(o.opening?.question, 'opening.question'), answer: string(o.opening?.answer, 'opening.answer')
      }
      const exampleSteps = o.exampleSteps === undefined ? undefined : list(o.exampleSteps, 'exampleSteps', 2, 10).map(step => ({
        text: string(step?.text, 'exampleSteps.text', 2000), why: string(step.why, 'exampleSteps.why', 2000) }))
      const checkpoint = o.checkpoint === undefined ? undefined : {
        question: string(o.checkpoint?.question, 'checkpoint.question'), answer: string(o.checkpoint?.answer, 'checkpoint.answer')
      }
      const keyPoints = o.keyPoints === undefined ? undefined : list(o.keyPoints, 'keyPoints', 2, 3).map(point => string(point, 'keyPoint', 400))
      expect(!keyPoints || new Set(keyPoints).size === keyPoints.length, 'distinct keyPoints')
      const questions = [practice, ...(practiceExtras ?? []), ...checks, ...(reviewChecks ?? [])].map(a => a.question.trim().replace(/\s+/g, ' ').toLowerCase())
      expect(new Set(questions).size === questions.length, 'distinct practice and check variants')
      return { id: objectiveId, goal: string(o.goal, 'goal', 400), evidence: string(o.evidence, 'evidence'),
        source: string(o.source, 'source'), explanation: string(o.explanation, 'explanation', 8000),
        example: string(o.example, 'example', 8000), practice, checks,
        ...(o.requiredEvidence && { requiredEvidence: o.requiredEvidence }),
        ...(o.contrastGroup !== undefined && { contrastGroup: string(o.contrastGroup, 'contrastGroup', 80) }), ...(opening && { opening }), ...(exampleSteps && { exampleSteps }), ...(checkpoint && { checkpoint }), ...(keyPoints && { keyPoints }), ...(reviewChecks && { reviewChecks }),
        ...(practiceExtras && { practiceExtras, selfCheckSize }) }
    })
  }))
  const reviewCards = list(v.reviewCards ?? [], 'reviewCards', 0, 500).map(c => {
    expect(objectives.has(c?.objectiveId), 'reviewCards.objectiveId')
    return { id: id(c.id, seen, 'reviewCard.id'), objectiveId: c.objectiveId,
      front: string(c.front, 'front'), back: string(c.back, 'back') }
  })
  expect(v.schemaVersion !== 3 || chapters.every(c => c.objectives.every(o => [...o.checks, ...(o.reviewChecks ?? [])].every(a => !recognitionTask(a.task)))), 'schema 3 checks require a produced answer')
  expect(v.schemaVersion >= 2 || chapters.every(c => c.objectives.every(o => [o.practice, ...(o.practiceExtras ?? []), ...o.checks, ...(o.reviewChecks ?? [])].every(a => !a.coding))), 'coding requires schema 2')
  return { format: v.format, schemaVersion: v.schemaVersion, id: id(v.id, new Set(), 'id'), version: number(v.version, 'version', 1),
    title: string(v.title, 'title', 120), chapters, reviewCards }
}
export const pathKey = p => p.id + '@' + p.version
export function freshStep() {
  return { phase: 'lesson', variant: 0, help: 'none', outcome: 'open', mode: 'local', prose: '', feedback: '' }
}
export function freshProgress() {
  return { ...freshStep(), passed: [], attempt: 0, transferred: [], practiceOnly: [], completedChapters: [] }
}
export function currentObjective(goals, { activeObjectiveId, passed }) {
  return activeObjectiveId === undefined ? goals.find(goal => !passed.includes(goal.id)) : goals.find(goal => goal.id === activeObjectiveId)
}
export function practiceCases(goal) {
  return [goal.practice, ...(goal.practiceExtras ?? [])]
}
export function selfCheckRequired(size) {
  return Math.ceil(size * 4 / 5)
}
export function selfCheckScore(round) {
  return round.answers.filter(answer => !answer.assisted && answer.verdict === 'correct').length
}
export function stepActivity(goal, phase, variant) {
  if (phase === 'practice' && goal) return goal.practiceExtras ? practiceCases(goal)[variant] : goal.practice
  if (phase === 'check') return goal?.checks[variant]
}
function draft(v, task, construct) {
  object(v, 'draft')
  const text = s => string(s, 'draft text', 20000, true)
  const members = (values, allowed) => {
    list(values, 'draft ids', 0, allowed.length)
    expect(values.every(x => allowed.includes(x)) && new Set(values).size === values.length, 'draft ids')
    return [...values]
  }
  if (task?.kind === 'calculation') {
    if (v.kind === 'text' && ['number','fraction'].includes(task.answer.kind)) return { kind: v.kind, value: text(v.value) }
    if (v.kind === 'fraction' && task.answer.kind === 'fraction') return { kind: v.kind, numerator: text(v.numerator), denominator: text(v.denominator) }
    if (v.kind === 'quantity' && task.answer.kind === 'quantity') return { kind: v.kind, value: text(v.value), unit: text(v.unit) }
  }
  if (task?.kind === 'true_false' && v.kind === 'boolean' && [true,false,null].includes(v.value)) return { kind: v.kind, value: v.value }
  if (task?.kind === 'long_text' && v.kind === 'text') return { kind: v.kind, value: text(v.value) }
  if (['single_choice','multiple_choice'].includes(task?.kind) && v.kind === 'selection') return { kind: v.kind, ids: members(v.ids, task.options.map(i => i.id)) }
  if (task?.kind === 'ordering' && v.kind === 'order') {
    const ids = members(v.ids, task.correctOrder)
    expect(construct || ids.length === task.correctOrder.length, 'draft order')
    return { kind: v.kind, ids }
  }
  if (['cloze','matching'].includes(task?.kind) && v.kind === 'fields') {
    const allowed = (task.gaps ?? task.pairs).map(i => i.id)
    const entries = Object.entries(object(v.values, 'draft fields'))
    members(entries.map(([k]) => k), allowed)
    return { kind: v.kind, values: Object.fromEntries(entries.map(([k,s]) => [k,text(s)])) }
  }
  expect(false, 'draft kind')
}
export function normalizePathDraft({ content, progress: p }, value) {
  object(value, 'draft')
  const goal = currentObjective(content.chapters.flatMap(c => c.objectives), p)
  const activity = stepActivity(goal, p.phase, p.variant)
  expect(activity && p.outcome === 'open', 'draft activity')
  return { prose: string(value.prose, 'prose', 4000, true),
    draft: draft(value.draft, activity.task, p.orderingInput === 'construct') }
}
export function normalizeReviewDraft(row, value) {
  const session = row.progress.reviewSession
  expect(session?.outcome === 'open', 'review draft')
  const goal = row.content.chapters.flatMap(c => c.objectives).find(g => g.id === session.queue[0])
  expect(goal, 'review goal')
  const activity = [...goal.checks, ...(goal.reviewChecks ?? [])].find(a => a.id === session.activityId)
  expect(activity, 'review activity')
  return draft(value, activity.task, true)
}
function practiceActivities(goals, passed) {
  const completed = new Set(passed)
  const activities = new Map()
  for (const goal of goals) {
    if (!completed.has(goal.id)) continue
    for (const activity of practiceCases(goal)) activities.set(activity.id, { activity, construct: false })
    for (const check of goal.checks) activities.set(check.id, { activity: check, construct: true })
  }
  return activities
}
function practiceDraft(activities, activityId, value) {
  const match = activities.get(activityId)
  expect(match, 'practiceDrafts.activityId')
  return draft(value, match.activity.task, match.construct)
}
export function normalizePracticeDraft({ content, progress }, activityId, value) {
  return practiceDraft(practiceActivities(content.chapters.flatMap(c => c.objectives), progress.passed), activityId, value)
}
function reviewProgress(v, goals, passed) {
  const result = {}
  const goalById = new Map(goals.map(g => [g.id, g]))
  const date = (value, field) => {
    expect(typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      new Date(value).toJSON()?.slice(0, 10) === value, field)
    return value
  }
  const caseTypes = ['new', 'repeat', 'lesson']
  if (v.reviews !== undefined) {
    const records = list(v.reviews, 'reviews', 0, passed.length)
    members(records.map(r => r?.objectiveId), passed, 'reviews.objectiveId')
    result.reviews = records.map(r => {
      const goal = goalById.get(r.objectiveId)
      const seen = members(r.seen, [...goal.checks, ...(goal.reviewChecks ?? [])].map(a => a.id), 'reviews.seen')
      const row = { objectiveId: goal.id, dueDate: date(r.dueDate, 'reviews.dueDate'), seen }
      if (r.exposureKnown !== undefined) {
        expect(typeof r.exposureKnown === 'boolean', 'reviews.exposureKnown')
        row.exposureKnown = r.exposureKnown
      }
      if (r.retention !== undefined) row.retention = choice(r.retention, 'retention', ['confirmed', 'reinforce'])
      if (r.successes !== undefined) row.successes = number(r.successes, 'reviews.successes')
      if (r.confirmedOn !== undefined) row.confirmedOn = date(r.confirmedOn, 'confirmedOn')
      if (r.learnedOn !== undefined) row.learnedOn = date(r.learnedOn, 'reviews.learnedOn')
      if (r.lastReview !== undefined) {
        row.lastReview = date(r.lastReview, 'reviews.lastReview')
        row.lastResult = choice(r.lastResult, 'reviews.lastResult', ['independent', 'missed', 'assisted'])
        row.lastCase = choice(r.lastCase, 'reviews.lastCase', caseTypes)
        if (r.gapDays !== undefined) row.gapDays = number(r.gapDays, 'reviews.gapDays')
        for (const [field, min, max] of [['stability', 0.1, 365000], ['difficulty', 1, 10]]) {
          expect(Number.isFinite(r[field]) && r[field] >= min && r[field] <= max, 'reviews.' + field)
          row[field] = r[field]
        }
        row.repetitions = number(r.repetitions, 'reviews.repetitions')
      }
      return row
    })
  }
  if (v.reviewSession !== undefined) {
    const session = object(v.reviewSession, 'reviewSession')
    const queue = members(session.queue, passed, 'reviewSession.queue', 1, 3)
    const goal = goalById.get(queue[0])
    expect(goal, 'review goal')
  const activity = [...goal.checks, ...(goal.reviewChecks ?? [])].find(a => a.id === session.activityId)
  expect(activity, 'review activity')
    expect(activity && result.reviews?.some(r => r.objectiveId === goal.id && r.seen.includes(activity.id)), 'reviewSession.activity')
    expect(typeof session.assisted === 'boolean' && typeof session.retry === 'boolean', 'reviewSession flags')
    result.reviewSession = { queue, activityId: activity.id, draft: draft(session.draft, activity.task, true),
      assisted: session.assisted, retry: session.retry, outcome: choice(session.outcome, 'reviewSession.outcome', ['open','correct','incorrect']),
      caseType: choice(session.caseType, 'reviewSession.caseType', caseTypes) }
    if (session.selfRating !== undefined) result.reviewSession.selfRating = string(session.selfRating, 'reviewSession.selfRating')
    if (session.hintRevealed !== undefined) {
      expect(typeof session.hintRevealed === 'boolean' && (!session.hintRevealed || session.assisted), 'reviewSession.hintRevealed')
      result.reviewSession.hintRevealed = session.hintRevealed
    }
    if (session.revealed !== undefined) {
      expect(session.revealed === true && session.assisted && session.outcome === 'incorrect', 'reviewSession.revealed')
      result.reviewSession.revealed = true
    }
  }
  return result
}
function answerResult(value, activity, construct) {
  const v = object(value, 'answer result')
  expect(activity && v.activityId === activity.id && typeof v.assisted === 'boolean', 'answer result activity')
  const verdict = choice(v.verdict, 'answer verdict', ['correct','partial','incorrect','revealed'])
  expect(verdict !== 'revealed' || v.assisted, 'revealed answer')
  const result = { activityId: activity.id, verdict, assisted: v.assisted }
  if (v.code !== undefined) {
    expect(activity.coding && v.prose === undefined && v.response === undefined, 'coding answer')
    result.code = codingEvidence(v.code, activity)
    expect(['correct', 'incorrect'].includes(verdict) && (verdict === 'correct') === result.code.passed, 'coding result')
  } else if (v.prose !== undefined) {
    expect(activity.written && v.response === undefined, 'written answer result')
    result.prose = string(v.prose, 'answer prose', 4000, verdict === 'revealed')
    if (verdict !== 'revealed') {
      const criteria = criterionResults(v.criteria, activity.written.criteria)
      expect(criteria, 'answer criteria')
      result.criteria = criteria
      if (v.selfRated !== undefined) {
        expect(v.selfRated === true && activity.written.input !== 'code', 'self rating')
        result.selfRated = true
      }
    }
  } else {
    expect(v.criteria === undefined, 'local answer criteria')
    if (v.response !== undefined) result.response = draft(v.response, activity.task, construct)
    else expect(verdict === 'revealed', 'answer result response')
  }
  return result
}
function codingEvidence(v, activity) {
  object(v, 'coding evidence')
  const files = normalizeCodingFiles(v.files)
  expect(Object.keys(files).sort().join() === Object.keys(activity.coding.files).sort().join(), 'coding file set')
  expect(typeof v.passed === 'boolean', 'coding passed')
  expect(v.fingerprint === codingFingerprint(activity.coding, files), 'stale coding evidence')
  return { files, passed: v.passed, runtime: string(v.runtime, 'runtime', 100),
    fingerprint: string(v.fingerprint, 'coding fingerprint', 400000) }
}
function selfCheckRound(value, goal) {
  const v = object(value, 'selfCheck')
  const size = goal?.selfCheckSize
  expect(size, 'selfCheck configured')
  const queue = members(v.queue, goal.checks.map(a => a.id), 'selfCheck.queue', size, size)
  const repeated = members(v.repeated, queue, 'selfCheck.repeated')
  const answers = list(v.answers, 'selfCheck.answers', 0, size).map((entry, index) =>
    answerResult(entry, goal.checks.find(a => a.id === queue[index]), true))
  return { queue, repeated, answers }
}
function studyStep(v, current) {
  object(v, 'study step')
  const phase = choice(v.phase, 'phase', ['lesson','practice','check'])
  const variant = number(v.variant, 'variant')
  const active = stepActivity(current, phase, variant)
  expect(phase === 'lesson' ? variant === 0 : !!active, 'activity')
  expect(!active || v.draft !== undefined, 'missing draft')
  const help = choice(v.help, 'help', ['none','hint','lesson','solution'])
  const outcome = choice(v.outcome, 'outcome', ['open','retry','next'])
  expect(outcome === 'open' || (outcome === 'next' ? phase === 'practice' : phase === 'check'), 'outcome')
  const orderingCheck = phase === 'check' && active?.task.kind === 'ordering'
  expect(v.orderingInput === undefined || (orderingCheck && v.orderingInput === 'construct'), 'ordering input')
  const construct = v.orderingInput === 'construct'
  const savedDraft = v.draft === undefined ? undefined : draft(v.draft, active?.task, construct)
  const resetOrder = orderingCheck && outcome === 'open' && !construct
  const mode = choice(v.mode, 'mode', ['local','written'])
  expect(mode === 'local' || active?.written, 'written mode')
  expect(mode === 'written' || !active || !explanationTask(active.task) || phase !== 'check', 'explanation mode')
  const seenChecks = v.seenChecks === undefined ? undefined : list(v.seenChecks, 'seenChecks', 0, current?.checks.length ?? 0)
  if (seenChecks) expect(new Set(seenChecks).size === seenChecks.length &&
    seenChecks.every(id => current?.checks.some(a => a.id === id)), 'seenChecks')
  const round = v.selfCheck === undefined ? undefined : selfCheckRound(v.selfCheck, current)
  if (round) {
    const index = round.answers.length - (outcome === 'open' ? 0 : 1)
    expect(phase === 'check' && active?.id === round.queue[index] && seenChecks?.includes(active.id), 'selfCheck position')
    expect(v.result === undefined, 'selfCheck answer result')
    expect(round.answers.length < round.queue.length || selfCheckScore(round) < selfCheckRequired(round.queue.length), 'selfCheck already passed')
  }
  expect(!current?.selfCheckSize || phase !== 'check' || round, 'selfCheck missing')
  const result = v.result === undefined ? undefined : answerResult(v.result, active, construct)
  const recall = v.recall === undefined ? undefined : string(v.recall, 'recall', 4000, true)
  const selfRating = v.selfRating === undefined ? undefined : string(v.selfRating, 'selfRating', 4000)
  expect(selfRating === undefined || (phase === 'check' && mode === 'written'), 'selfRating position')
  let lessonWork
  if (v.lessonWork !== undefined) {
    const work = object(v.lessonWork, 'lessonWork')
    lessonWork = { shown: number(work.shown, 'lessonWork.shown', 1),
      ...(work.opening !== undefined && { opening: string(work.opening, 'lessonWork.opening', 4000, true) }),
      ...(work.summary !== undefined && { summary: string(work.summary, 'lessonWork.summary') }),
      ...(work.checkpoint !== undefined && { checkpoint: string(work.checkpoint, 'lessonWork.checkpoint') }),
      ...(work.guess !== undefined && { guess: string(work.guess, 'lessonWork.guess', 4000, true) }),
      ...(work.draft !== undefined && { draft: string(work.draft, 'lessonWork.draft', 4000, true) }),
      ...(work.explain !== undefined && { explain: string(work.explain, 'lessonWork.explain', 4000, true) }),
      ...(work.confidence !== undefined && { confidence: choice(work.confidence, 'lessonWork.confidence', ['sure','partly','unsure']) }) }
  }
  const cases = current ? practiceCases(current) : []
  const missed = v.missed === undefined ? undefined : members(v.missed, cases.map(a => a.id), 'missed')
  expect(v.redoing === undefined || (v.redoing === true && phase === 'practice'), 'redoing')
  expect(v.skipped === undefined || (v.skipped === true && phase === 'check' && current?.selfCheckSize), 'skipped')
  let practiceAnswers
  if (current?.practiceExtras && phase !== 'lesson' && !v.skipped) {
    if (phase === 'practice' && outcome === 'next') {
      expect(result?.verdict === 'correct' || result?.verdict === 'revealed', 'completed practice result')
    }
    const size = phase === 'practice' && !v.redoing ? variant : cases.length
    practiceAnswers = list(v.practiceAnswers ?? [], 'practiceAnswers', size, size)
      .map((entry, index) => {
        const answer = answerResult(entry, cases[index], false)
        expect(answer.verdict === 'correct' || answer.verdict === 'revealed', 'practiceAnswers verdict')
        return answer
      })
  }
  return { phase, variant, help, outcome, mode,
    prose: string(v.prose, 'prose', 4000, true), feedback: string(v.feedback, 'feedback', 8000, true),
    ...(seenChecks && { seenChecks: [...seenChecks] }),
    ...(construct || resetOrder ? { orderingInput: 'construct' } : {}),
    ...(savedDraft === undefined ? {} : { draft: resetOrder ? { kind: 'order', ids: [] } : savedDraft }),
    ...(round && { selfCheck: round }),
    ...(practiceAnswers?.length && { practiceAnswers }),
    ...(result && { result }),
    ...(recall !== undefined && { recall }),
    ...(lessonWork && { lessonWork }),
    ...(missed?.length && { missed }),
    ...(v.redoing && { redoing: true }),
    ...(v.skipped && { skipped: true }),
    ...(selfRating !== undefined && { selfRating })
  }
}
function progress(v, content) {
  object(v, 'progress')
  const goals = content.chapters.flatMap(c => c.objectives)
  const passed = list(v.passed, 'passed', 0, goals.length)
  const goalById = new Map(goals.map(goal => [goal.id, goal]))
  expect(new Set(passed).size === passed.length && passed.every(id => goalById.has(id)), 'passed objectives')
  const current = currentObjective(goals, v)
  expect(v.activeObjectiveId === undefined || (current && !passed.includes(current.id)), 'activeObjectiveId')

  const transferred = list(v.transferred, 'transferred', 0, content.reviewCards.length)
  expect(new Set(transferred).size === transferred.length && transferred.every(x => content.reviewCards.some(c => c.id === x && passed.includes(c.objectiveId))), 'transferred')
  const practiceOnly = list(v.practiceOnly ?? [], 'practiceOnly', 0, goals.length * 8)
  const writtenIds = new Set(goals.flatMap(g => g.checks.filter(c => c.written).map(c => c.id)))
  expect(new Set(practiceOnly).size === practiceOnly.length && practiceOnly.every(id => writtenIds.has(id)), 'practiceOnly')
  const result = { ...studyStep(v, current), ...reviewProgress(v, goals, passed),
    passed: goals.filter(g => passed.includes(g.id)).map(g => g.id),
    attempt: number(v.attempt, 'attempt'), transferred: [...transferred], practiceOnly: [...practiceOnly]
  }
  if (v.codingDrafts !== undefined) {
    const activities = new Map(goals.flatMap(g => [...practiceCases(g), ...g.checks, ...(g.reviewChecks ?? [])]).filter(a => a.coding).map(a => [a.id, a]))
    const seen = new Set()
    result.codingDrafts = list(v.codingDrafts, 'coding drafts', 0, activities.size * 3).map(d => {
      const activity = activities.get(d?.activityId)
      const scope = choice(d.scope, 'coding scope', ['practice', 'check', 'review'])
      const key = scope + ':' + d.activityId
      expect(activity && !seen.has(key), 'coding draft activity'); seen.add(key)
      const files = normalizeCodingFiles(d.files)
      expect(Object.keys(files).sort().join() === Object.keys(activity.coding.files).sort().join(), 'coding files')
      expect(Object.hasOwn(files, d.selected) && typeof d.assisted === 'boolean', 'coding draft selection')
      return { activityId: activity.id, scope, files, selected: d.selected, assisted: d.assisted,
        attempt: number(d.attempt, 'coding attempt'), fingerprint: string(d.fingerprint, 'coding task fingerprint', 200000) }
    })
  }
  if (v.contacts !== undefined) {
    const seen = new Set()
    result.contacts = list(v.contacts, 'contacts', 0, goals.length).map(c => {
      expect(goalById.has(c?.objectiveId) && !seen.has(c.objectiveId), 'contact objective')
      seen.add(c.objectiveId)
      expect(Number.isSafeInteger(c.at) && c.at >= 0 && validDay(c.day), 'contact time')
      return { objectiveId: c.objectiveId, at: c.at, day: c.day, kind: choice(c.kind, 'contact kind', ['lesson','solution','practice','feedback']) }
    })
  }
  if (v.attempts !== undefined) result.attempts = list(v.attempts, 'attempts', 0, 100000).map(a => {
    const goal = goalById.get(a?.objectiveId)
    const activity = goal && [...practiceCases(goal), ...goal.checks, ...(goal.reviewChecks ?? [])].find(c => c.id === a.result?.activityId)
    expect(activity && Number.isSafeInteger(a.at) && a.at >= 0 && validDay(a.day), 'attempt')
    return { objectiveId: goal.id, at: a.at, day: a.day, phase: choice(a.phase, 'attempt phase', ['practice','check','review']),
      attempt: number(a.attempt, 'attempt number'), result: answerResult(a.result, activity, true) }
  })
  if (v.roundHistory !== undefined) result.roundHistory = list(v.roundHistory, 'roundHistory', 0, 10000).map(h => {
    expect(goalById.has(h?.objectiveId), 'history objective')
    const round = selfCheckRound(h.round, goalById.get(h.objectiveId))
    expect(round.answers.length === round.queue.length, 'history complete round')
    return { objectiveId: h.objectiveId, round }
  })
  if (v.gaps !== undefined) result.gaps = list(v.gaps, 'gaps', 0, goals.length * 8).map(g => {
    const goal = goalById.get(g?.objectiveId)
    expect(goal && [...goal.checks, ...(goal.reviewChecks ?? [])].some(a => (a.skillGroup ?? a.id) === g.group), 'gap group')
    return { objectiveId: goal.id, group: g.group, ...(g.practice === true && { practice: true }) }
  })
  if (v.unavailableCode !== undefined) result.unavailableCode = members(v.unavailableCode, goals.map(g => g.id), 'unavailableCode')
  if (v.codeValidations !== undefined) {
    expect(Array.isArray(v.codeValidations), 'code validations')
    members(v.codeValidations.map(c => c?.activityId), [...writtenIds], 'code validation ids')
    result.codeValidations = v.codeValidations.map(c => ({ activityId: c.activityId,
      model: string(c.model, 'validation model', 400), fingerprint: string(c.fingerprint, 'validation fingerprint', 30000) }))
  }
  if (v.activeObjectiveId !== undefined) result.activeObjectiveId = current.id
  const chapterIds = content.chapters.map(c => c.id)
  // Progress saved before chapter gates existed: fully passed chapters stay open.
  result.completedChapters = v.completedChapters === undefined
    ? content.chapters.filter(c => c.objectives.every(o => passed.includes(o.id))).map(c => c.id)
    : members(v.completedChapters, chapterIds, 'completedChapters')
  if (v.chapterTest !== undefined) result.chapterTest = chapterTest(v.chapterTest, content, passed)
  if (v.pausedObjectives !== undefined) {
    const seen = new Set()
    result.pausedObjectives = list(v.pausedObjectives, 'pausedObjectives', 0, goals.length).map(entry => {
      const goal = goalById.get(entry?.objectiveId)
      expect(goal && goal !== current && !passed.includes(goal.id) && !seen.has(goal.id), 'pausedObjectives.objectiveId')
      seen.add(goal.id)
      return { objectiveId: goal.id, step: studyStep(entry.step, goal) }
    })
  }
  if (v.practiceDrafts !== undefined) {
    const activities = practiceActivities(goals, passed)
    const seen = new Set()
    result.practiceDrafts = list(v.practiceDrafts, 'practiceDrafts', 0, activities.size).map(entry => {
      const activityId = entry?.activityId
      expect(!seen.has(activityId), 'practiceDrafts.activityId')
      seen.add(activityId)
      return { activityId, draft: practiceDraft(activities, activityId, entry?.draft) }
    })
  }
  if (v.lastPass !== undefined) {
    const pass = v.lastPass
    expect(passed.includes(pass?.objectiveId), 'lastPass.objectiveId')
    const goal = goalById.get(pass.objectiveId)
    result.lastPass = { objectiveId: pass.objectiveId, feedback: string(pass.feedback, 'lastPass.feedback', 8000, true) }
    if (pass.result !== undefined) result.lastPass.result = answerResult(pass.result, goal.checks.find(a => a.id === pass.result?.activityId), true)
  }
  if (v.completedChecks !== undefined) {
    const entries = list(v.completedChecks, 'completedChecks', 0, passed.length)
    members(entries.map(entry => entry?.objectiveId), passed, 'completedChecks.objectiveId')
    result.completedChecks = entries.map(({ objectiveId, round: savedRound, confidence }) => {
      const round = selfCheckRound(savedRound, goalById.get(objectiveId))
      expect(round.answers.length === round.queue.length && selfCheckScore(round) >= selfCheckRequired(round.queue.length), 'completedChecks round')
      return { objectiveId, round, ...(confidence !== undefined && { confidence: choice(confidence, 'completedChecks.confidence', ['sure','partly','unsure']) }) }
    })
  }
  return result
}
function chapterTest(value, content, passed) {
  const v = object(value, 'chapterTest')
  const chapter = content.chapters.find(c => c.id === v.chapterId)
  expect(chapter, 'chapterTest.chapterId')
  const known = content.chapters.slice(0, content.chapters.indexOf(chapter) + 1).flatMap(c => c.objectives)
  const queue = members(v.queue, known.map(o => o.id).filter(id => passed.includes(id)), 'chapterTest.queue', 1)
  const goal = known.find(o => o.id === queue[0])
  const activity = goal.checks.find(a => a.id === v.activityId)
  expect(activity && !activity.coding, 'chapterTest.activityId')
  const result = v.result === undefined ? undefined : answerResult(v.result, activity, true)
  return { chapterId: chapter.id, queue, activityId: activity.id, draft: draft(v.draft, activity.task, true),
    total: number(v.total, 'chapterTest.total', 1),
    ...(v.recall !== undefined && { recall: string(v.recall, 'chapterTest.recall', 4000, true) }),
    ...(v.selfRating !== undefined && { selfRating: string(v.selfRating, 'chapterTest.selfRating') }),
    ...(v.assisted === true && { assisted: true }),
    ...(v.consulted !== undefined && { consulted: members(v.consulted, queue, 'chapterTest.consulted') }),
    ...(result && { result }) }
}
export function normalizePaths(v) {
  const seen = new Set()
  return list(v,'learningPaths',0,100).map(row => {
    const content = normalizePath(row?.content)
    expect(!seen.has(pathKey(content)), 'duplicate path version')
    seen.add(pathKey(content))
    return {content, progress: progress(row.progress, content)}
  })
}
