import type { Activity, PathAnswerResult } from '../../shared/learning-paths.mjs'
import { t } from '../i18n'
import { evaluateResponse } from './tasks'
import type { StudyResponse } from './types'

export function localPathResult(activity: Activity, response: StudyResponse, assisted = false, revealed = false): PathAnswerResult {
  const verdict = revealed ? 'revealed' : evaluateResponse(activity, response)?.verdict
  return {
    activityId: activity.id, response, assisted: assisted || revealed,
    verdict: verdict === 'partially_correct' ? 'partial' : verdict === 'correct' || verdict === 'revealed' ? verdict : 'incorrect',
  }
}

/** The learner compares a fixed answer with the reference and ticks the criteria it really meets. */
export function selfRated(activity: Activity, prose: string, met: string[], assisted: boolean): PathAnswerResult {
  const criteria = activity.written!.criteria.map(c => ({ id: c.id,
    status: met.includes(c.id) ? 'satisfied' as const : 'missing' as const, reason: t('path.self.reason') }))
  const count = criteria.filter(c => c.status === 'satisfied').length
  return { activityId: activity.id, prose, criteria, selfRated: true, assisted,
    verdict: count === criteria.length ? 'correct' : count ? 'partial' : 'incorrect' }
}
