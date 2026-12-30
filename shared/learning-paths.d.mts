import type { TaskDefinition, StudyResponse } from '../src/domain/types'
import type { CodingTask } from './coding.mjs'

export interface Criterion { id: string; description: string }
export interface WrittenCheck {
  input?: 'text' | 'code' | 'formula'; language?: string
  practiceOnly?: boolean; question: string; reference: string; criteria: Criterion[]
  paraphrase: string; partial: string; misconception: string
}
export interface Activity {
  id: string; question: string; task: TaskDefinition; hint: string; solution: string; feedback: string
  skillGroup?: string
  /** Solved steps shown above a practice question; `flawed` marks an example with a mistake to find. */
  given?: { steps: string[]; flawed?: true }
  written?: WrittenCheck
  coding?: CodingTask
}
export interface Objective {
  id: string; goal: string; evidence: string; source: string; explanation: string; example: string
  opening?: { question: string; answer: string }; reviewChecks?: Activity[]
  requiredEvidence?: 'code'; contrastGroup?: string
  exampleSteps?: { text: string; why: string }[]; checkpoint?: { question: string; answer: string }; keyPoints?: string[]
  practice: Activity; checks: Activity[]
  practiceExtras?: Activity[]
  selfCheckSize?: number
}
export interface Chapter { id: string; title: string; objectives: Objective[] }
export interface ReviewCard { id: string; objectiveId: string; front: string; back: string }
export interface LearningPath {
  format: 'smartL3arn.learningPath'; schemaVersion: 1 | 2 | 3; id: string; version: number; title: string
  chapters: Chapter[]; reviewCards: ReviewCard[]
}
export interface ObjectiveReview {
  objectiveId: string; dueDate: string; seen: string[]; exposureKnown?: boolean; learnedOn?: string
  lastReview?: string; stability?: number; difficulty?: number; repetitions?: number
  lastResult?: 'independent' | 'missed' | 'assisted'; gapDays?: number
  lastCase?: 'new' | 'repeat' | 'lesson'
  retention?: 'confirmed' | 'reinforce'; confirmedOn?: string
  /** Independent successes on separate later days since the last miss. */
  successes?: number
}
export interface LessonWork {
  shown: number; checkpoint?: string; guess?: string; explain?: string; draft?: string; opening?: string; summary?: string; confidence?: 'sure' | 'partly' | 'unsure'
}
export interface ReviewSession {
  queue: string[]; activityId: string; draft: StudyResponse
  hintRevealed?: boolean
  selfRating?: string
  caseType: 'new' | 'repeat' | 'lesson'; assisted: boolean; retry: boolean
  outcome: 'open' | 'correct' | 'incorrect'
  revealed?: true
}
export interface PathAnswerResult {
  activityId: string
  verdict: 'correct' | 'partial' | 'incorrect' | 'revealed'
  assisted: boolean
  response?: StudyResponse
  prose?: string
  criteria?: { id: string; status: 'satisfied' | 'missing' | 'unclear'; reason: string }[]
  selfRated?: true
  code?: { files: Record<string, string>; passed: boolean; runtime: string; fingerprint: string }
}
export interface CodingDraft {
  activityId: string; scope: 'practice' | 'check' | 'review'; files: Record<string, string>; selected: string
  assisted: boolean; attempt: number; fingerprint: string
}
export interface SelfCheckRound {
  queue: string[]
  repeated: string[]
  answers: PathAnswerResult[]
}
export interface ObjectiveStep { phase: 'lesson' | 'practice' | 'check'; variant: number
  help: 'none' | 'hint' | 'lesson' | 'solution'; outcome: 'open' | 'retry' | 'next'
  mode: 'local' | 'written'; prose: string; draft?: StudyResponse; feedback: string; seenChecks?: string[]
  orderingInput?: 'construct'
  lessonWork?: LessonWork
  /** Practice cases that were only solved with the solution shown and have to be repeated. */
  missed?: string[]
  redoing?: true
  /** The learner went from the lesson straight to the self-check. */
  skipped?: true
  /** Free answer given before the options of a recognition check are shown. */
  recall?: string
  /** Submitted explanation that is waiting for the learner's own criteria rating. */
  selfRating?: string
  result?: PathAnswerResult
  selfCheck?: SelfCheckRound
  practiceAnswers?: PathAnswerResult[]
}
export interface Progress extends ObjectiveStep {
  codingDrafts?: CodingDraft[]
  contacts?: { objectiveId: string; at: number; day: string; kind: 'lesson' | 'solution' | 'practice' | 'feedback' }[]
  attempts?: { objectiveId: string; at: number; day: string; phase: 'practice' | 'check' | 'review'; attempt: number; result: PathAnswerResult }[]
  roundHistory?: { objectiveId: string; round: SelfCheckRound }[]
  gaps?: { objectiveId: string; group: string; practice?: true }[]
  /** Code objectives whose local runtime did not start on this device; they never lock chapters. */
  unavailableCode?: string[]
  codeValidations?: { activityId: string; model: string; fingerprint: string }[]
  passed: string[]; attempt: number; transferred: string[]; practiceOnly: string[]
  reviews?: ObjectiveReview[]; reviewSession?: ReviewSession
  activeObjectiveId?: string
  completedChapters?: string[]
  chapterTest?: ChapterTest
  pausedObjectives?: { objectiveId: string; step: ObjectiveStep }[]
  practiceDrafts?: { activityId: string; draft: StudyResponse }[]
  lastPass?: { objectiveId: string; feedback: string; result?: PathAnswerResult }
  completedChecks?: { objectiveId: string; round: SelfCheckRound; confidence?: LessonWork['confidence'] }[]
}
export interface ChapterTest {
  chapterId: string; queue: string[]; activityId: string; draft: StudyResponse; total: number
  recall?: string; selfRating?: string; assisted?: true; consulted?: string[]; result?: PathAnswerResult
}
export interface SavedPath { content: LearningPath; progress: Progress }
export function recognitionTask(task: TaskDefinition): boolean
export function explanationTask(task: TaskDefinition): boolean
export function missingSource(value: unknown): string[] | null
export function normalizePath(value: unknown): LearningPath
export function normalizePaths(value: unknown): SavedPath[]
export function normalizePathDraft(row: SavedPath, value: unknown): Required<Pick<Progress, 'prose' | 'draft'>>
export function freshProgress(): Progress
export function pathKey(path: Pick<LearningPath,'id'|'version'>): string
export function normalizeReviewDraft(row: SavedPath, value: unknown): StudyResponse
export function freshStep(): ObjectiveStep
export function currentObjective(goals: Objective[], progress: Pick<Progress, 'passed' | 'activeObjectiveId'>): Objective | undefined
export function normalizePracticeDraft(row: SavedPath, activityId: string, value: unknown): StudyResponse
export function practiceCases(goal: Objective): Activity[]
export function stepActivity(goal: Objective | undefined, phase: ObjectiveStep['phase'], variant: number): Activity | undefined
export function selfCheckRequired(size: number): number
export function selfCheckScore(round: SelfCheckRound): number
