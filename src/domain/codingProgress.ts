import { codingFingerprint, codingRuntimeVersion, type CodingRun } from '../../shared/coding.mjs'
import type { Activity, CodingDraft, PathAnswerResult, Progress } from '../../shared/learning-paths.mjs'

export function codingResult(activity: Activity, draft: CodingDraft, run: CodingRun): PathAnswerResult | undefined {
  if (!activity.coding || draft.fingerprint !== JSON.stringify(activity.coding) || run.status !== 'complete'
    || run.fingerprint !== codingFingerprint(activity.coding, draft.files) || run.runtime !== codingRuntimeVersion
    || run.tests.length !== activity.coding.tests.length || new Set(run.tests.map(test => test.id)).size !== run.tests.length
    || run.tests.some((test, index) => test.id !== activity.coding!.tests[index]!.id)) return
  const passed = run.tests.every(test => test.passed)
  return { activityId: activity.id, verdict: passed ? 'correct' : 'incorrect', assisted: draft.assisted,
    code: { files: { ...draft.files }, passed, runtime: run.runtime, fingerprint: run.fingerprint } }
}
export function codingEvidence(progress: Progress, objectiveId: string) {
  const attempts = progress.attempts?.filter(a => a.objectiveId === objectiveId) ?? []
  return {
    understanding: attempts.some(a => !a.result.code && a.result.verdict === 'correct' && !a.result.assisted),
    supported: attempts.some(a => a.result.verdict === 'correct' && a.result.code?.passed && a.result.code.runtime === codingRuntimeVersion && a.result.assisted),
    independent: attempts.some(a => a.result.verdict === 'correct' && a.result.code?.passed && a.result.code.runtime === codingRuntimeVersion && !a.result.assisted),
  }
}
