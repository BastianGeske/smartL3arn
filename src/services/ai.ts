import { criterionResults } from '../../shared/rubric.mjs'
import { Capacitor, registerPlugin } from '@capacitor/core'
import { buildEvaluationRequest } from '../../shared/ai-request.mjs'

type AiBridge = Pick<NonNullable<Window['smartL3arn']>,
  'evaluateCriteria' | 'getAiStatus' | 'testOpenRouterConnection' | 'saveOpenRouterKey' | 'removeOpenRouterKey' | 'restoreBuildKey' | 'evaluateAnswer' | 'getApiUsage' | 'getAiDiagnostics'>
interface ProviderBody { model?: string; choices?: { message?: { content?: string } }[] }

const nativeAi = registerPlugin<{
  getAiStatus: AiBridge['getAiStatus']
  testOpenRouterConnection: AiBridge['testOpenRouterConnection']
  getApiUsage: AiBridge['getApiUsage']
  getAiDiagnostics: AiBridge['getAiDiagnostics']
  saveOpenRouterKey: (options: { apiKey: string }) => ReturnType<AiBridge['saveOpenRouterKey']>
  removeOpenRouterKey: AiBridge['removeOpenRouterKey']
  restoreBuildKey: NonNullable<AiBridge['restoreBuildKey']>
  evaluateCriteria: (input: Parameters<NonNullable<AiBridge['evaluateCriteria']>>[0] & { request?: Record<string, unknown> }) => Promise<{ ok: boolean; reason?: string; body?: ProviderBody }>
  evaluateAnswer: (input: Parameters<AiBridge['evaluateAnswer']>[0] & { request?: Record<string, unknown> }) => Promise<{ ok: boolean; reason?: string; body?: ProviderBody }>
}>('NativeAi')

const verdicts = ['correct', 'mostly_correct', 'partially_correct', 'incorrect']
async function androidRequest(input: object) {
  if (Capacitor.getPlatform() !== 'android') return {}
  const status = await nativeAi.getAiStatus()
  return { request: buildEvaluationRequest(input, status.model ?? 'openrouter/free').body }
}

const mobileAi: AiBridge = {
  getAiStatus: () => nativeAi.getAiStatus(),
  testOpenRouterConnection: () => nativeAi.testOpenRouterConnection(),
  getApiUsage: () => nativeAi.getApiUsage(),
  getAiDiagnostics: () => nativeAi.getAiDiagnostics(),
  saveOpenRouterKey: (apiKey) => nativeAi.saveOpenRouterKey({ apiKey }),
  removeOpenRouterKey: () => nativeAi.removeOpenRouterKey(),
  restoreBuildKey: () => nativeAi.restoreBuildKey(),
  async evaluateCriteria(input) {
    let request
    try { request = await androidRequest({ ...input, evaluationScope: 'criteria' }) } catch { return { ok: false, reason: 'invalid-input' } }
    const response = await nativeAi.evaluateCriteria({ ...input, ...request })
    if (!response.ok) return { ok: false, reason: response.reason }
    try {
      const criteria = criterionResults(JSON.parse(response.body?.choices?.[0]?.message?.content ?? '').criteria, input.criteria)
      if (criteria) return { ok: true, result: { criteria } }
    } catch { /* Invalid provider response. */ }
    return { ok: false, reason: 'invalid-response' }
  },
  async evaluateAnswer(input) {
    if (!input || typeof input.deckName !== 'string' || input.deckName.length > 4000 || [input.question, input.referenceAnswer, input.userAnswer].some(
      value => typeof value !== 'string' || !value.trim() || value.length > 4000,
    )) return { ok: false, reason: 'invalid-input' }
    const scope = input.evaluationScope ?? 'answer'
    if (!['answer', 'working', 'answer_and_working'].includes(scope)) return { ok: false, reason: 'invalid-input' }
    if (scope !== 'answer' && (typeof input.referenceWorking !== 'string' || input.referenceWorking.length > 4000
      || typeof input.userWorking !== 'string' || !input.userWorking.trim() || input.userWorking.length > 4000)) return { ok: false, reason: 'invalid-input' }
    let request
    try { request = await androidRequest(input) } catch { return { ok: false, reason: 'invalid-input' } }
    const response = await nativeAi.evaluateAnswer({ ...input, ...request })
    if (!response.ok) return { ok: false, reason: response.reason || 'unavailable' }
    try {
      const parsed = JSON.parse(response.body?.choices?.[0]?.message?.content ?? '')
      if (!verdicts.includes(parsed?.verdict) || typeof parsed.feedback !== 'string'
        || !parsed.feedback.trim()) return { ok: false, reason: 'invalid-response' }
      if (scope === 'answer_and_working' && (!verdicts.includes(parsed?.working?.verdict)
        || typeof parsed?.working?.feedback !== 'string' || !parsed.working.feedback.trim())) return { ok: false, reason: 'invalid-response' }
      return { ok: true, result: { verdict: parsed.verdict,
        feedback: parsed.feedback.trim().slice(0, 240), model: response.body?.model,
        ...(scope === 'answer_and_working' ? { working: { verdict: parsed.working.verdict, feedback: parsed.working.feedback.trim().slice(0, 240) } } : {}) } }
    } catch { return { ok: false, reason: 'invalid-response' } }
  },
}

export function getAiBridge(): AiBridge | undefined {
  return window.smartL3arn ?? (['ios', 'android'].includes(Capacitor.getPlatform()) ? mobileAi : undefined)
}
