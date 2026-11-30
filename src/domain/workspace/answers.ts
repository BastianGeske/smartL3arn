import type { StudyResponse, TaskDefinition } from '../types'
import type { AnswerInsertionTarget } from './types'
import { t } from '../../i18n'
export function answerTargets(response: StudyResponse | undefined, task?: TaskDefinition): AnswerInsertionTarget[] {
  if (!response) return []
  switch (response.kind) {
    case 'text': return [{ id: 'value', label: t('task.result'), current: response.value }]
    case 'quantity': return [{ id: 'value', label: t('task.value'), current: response.value }]
    case 'fraction': return [{ id: 'numerator', label: t('task.numerator'), current: response.numerator }, { id: 'denominator', label: t('task.denominator'), current: response.denominator }]
    case 'fields': return task?.kind === 'cloze' ? task.gaps.filter(g => g.kind === 'number').map(g => ({ id: g.id, label: g.id, current: response.values[g.id] ?? '' })) : []
    default: return []
  }
}
export function insertResult(response: StudyResponse, target: string, value: string): StudyResponse {
  if ((response.kind === 'text' || response.kind === 'quantity') && target === 'value') return { ...response, value }
  if (response.kind === 'fraction' && (target === 'numerator' || target === 'denominator')) return { ...response, [target]: value }
  if (response.kind === 'fields') return { ...response, values: { ...response.values, [target]: value } }
  return response
}
