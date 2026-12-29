import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getAiBridge } from './ai'

const native = vi.hoisted(() => ({ evaluateCriteria: vi.fn(), evaluateAnswer: vi.fn(), getAiStatus: vi.fn(), testOpenRouterConnection: vi.fn(),
  saveOpenRouterKey: vi.fn(), removeOpenRouterKey: vi.fn(), getApiUsage: vi.fn(), getAiDiagnostics: vi.fn() }))
vi.mock('@capacitor/core', () => ({
  Capacitor: { getPlatform: () => 'ios' }, registerPlugin: () => native,
}))

const input = { deckName: 'Biologie', question: 'Was ist Photosynthese?',
  referenceAnswer: 'Umwandlung von Lichtenergie in chemische Energie',
  userAnswer: 'Pflanzen nutzen Licht, um Zucker zu bilden.', language: 'de' as const }

beforeEach(() => { vi.clearAllMocks(); delete window.smartL3arn })

describe('iOS AI bridge', () => {
  it.each([{ ok: true }, { ok: false, reason: 'auth' }])('returns the native connection result without sending credentials: %j', async result => {
    native.testOpenRouterConnection.mockResolvedValue(result)
    expect(await getAiBridge()!.testOpenRouterConnection()).toEqual(result)
    expect(native.testOpenRouterConnection).toHaveBeenCalledWith()
    expect(native.evaluateAnswer).not.toHaveBeenCalled()
    expect(native.saveOpenRouterKey).not.toHaveBeenCalled()
  })
  it('loads persistent native usage and diagnostics', async () => {
    const usage = { model: 'test/model', groups: [], persistenceError: false, unreadableEntries: 0 }
    const logs = { filename: 'test.jsonl', content: '', persistenceError: false }
    native.getApiUsage.mockResolvedValue(usage)
    native.getAiDiagnostics.mockResolvedValue(logs)
    expect(await getAiBridge()!.getApiUsage()).toEqual(usage)
    expect(await getAiBridge()!.getAiDiagnostics()).toEqual(logs)
  })
  it('sends a structured evaluation through the native transport and accepts valid feedback', async () => {
    native.evaluateAnswer.mockResolvedValue({ ok: true, body: { model: 'provider/model', choices: [
      { message: { content: JSON.stringify({ verdict: 'correct', feedback: 'Richtig.' }) } },
    ] } })
    const result = await getAiBridge()!.evaluateAnswer(input)
    expect(result).toEqual({ ok: true, result: {
      verdict: 'correct', feedback: 'Richtig.', model: 'provider/model',
    } })
    expect(native.evaluateAnswer).toHaveBeenCalledWith(input)
    expect(native.evaluateAnswer.mock.calls[0][0]).not.toHaveProperty('body')
    expect(native.evaluateAnswer.mock.calls[0][0]).not.toHaveProperty('apiKey')
  })

  it.each(['not json', '{"verdict":"invented","feedback":"OK"}',
    '{"verdict":"correct","feedback":""}'])('rejects invalid model output: %s', async content => {
    native.evaluateAnswer.mockResolvedValue({ ok: true, body: { choices: [{ message: { content } }] } })
    expect(await getAiBridge()!.evaluateAnswer(input)).toEqual({ ok: false, reason: 'invalid-response' })
  })

  it('preserves authentication errors for the existing fallback UI', async () => {
    native.evaluateAnswer.mockResolvedValue({ ok: false, reason: 'auth' })
    expect(await getAiBridge()!.evaluateAnswer(input)).toEqual({ ok: false, reason: 'auth' })
  })

  it('does not send oversized card data', async () => {
    expect(await getAiBridge()!.evaluateAnswer({ ...input, question: 'x'.repeat(4001) }))
      .toEqual({ ok: false, reason: 'invalid-input' })
    expect(native.evaluateAnswer).not.toHaveBeenCalled()
  })

  it('validates and stores keys through the native plugin', async () => {
    native.saveOpenRouterKey.mockResolvedValue({ ok: true })
    await getAiBridge()!.saveOpenRouterKey('test-key')
    expect(native.saveOpenRouterKey).toHaveBeenCalledWith({ apiKey: 'test-key' })
  })
  it('requires separate working feedback when both answer and working are requested', async () => {
    const request = { ...input, evaluationScope: 'answer_and_working' as const, referenceWorking: '', userWorking: 'Ein Rechenweg.' }
    native.evaluateAnswer.mockResolvedValueOnce({ ok: true, body: { choices: [{ message: { content: JSON.stringify({ verdict: 'correct', feedback: 'Richtig.' }) } }] } })
    expect(await getAiBridge()!.evaluateAnswer(request)).toEqual({ ok: false, reason: 'invalid-response' })
    native.evaluateAnswer.mockResolvedValueOnce({ ok: true, body: { choices: [{ message: { content: JSON.stringify({ verdict: 'correct', feedback: 'Ergebnis richtig.', working: { verdict: 'incorrect', feedback: 'Schritt falsch.' } }) } }] } })
    expect(await getAiBridge()!.evaluateAnswer(request)).toMatchObject({ ok: true, result: { verdict: 'correct', working: { verdict: 'incorrect' } } })
  })
  it('rejects oversized working before contacting the native bridge', async () => {
    expect(await getAiBridge()!.evaluateAnswer({ ...input, evaluationScope: 'working', referenceWorking: '', userWorking: 'x'.repeat(4001) })).toEqual({ ok: false, reason: 'invalid-input' })
    expect(native.evaluateAnswer).not.toHaveBeenCalled()
  })
})

it('forwards code evidence metadata through the native criteria bridge without changing the source', async () => {
  const criteria = [{ id: 'syntax', description: 'Valid Python.' }]
  const source = '  return value\n'
  native.evaluateCriteria.mockResolvedValue({ ok: true, body: { choices: [{ message: { content: JSON.stringify({
    criteria: [{ id: 'syntax', status: 'satisfied', reason: 'Valid.' }],
  }) } }] } })
  const request = { ...input, userAnswer: source, referenceAnswer: source, criteria,
    answerFormat: 'code' as const, codeLanguage: 'Python' }
  expect((await getAiBridge()!.evaluateCriteria!(request)).ok).toBe(true)
  expect(native.evaluateCriteria).toHaveBeenCalledWith(request)
})


it('preserves complete native answer and working feedback beyond 240 characters', async () => {
  const feedback = 'Eine wesentliche Begründung fehlt noch. '.repeat(8) + 'Ergänze sie mit Bezug auf die Aufgabe.'
  const workingFeedback = 'Der Rechenweg ist nachvollziehbar. '.repeat(8) + 'Prüfe noch die Einheit.'
  native.evaluateAnswer.mockResolvedValue({ ok: true, body: { choices: [{ message: { content: JSON.stringify({
    verdict: 'partially_correct', feedback: '  ' + feedback + '  ', working: { verdict: 'mostly_correct', feedback: workingFeedback },
  }) } }] } })
  const result = await getAiBridge()!.evaluateAnswer({ ...input, evaluationScope: 'answer_and_working', referenceWorking: '', userWorking: 'Working' })
  expect(result).toMatchObject({ ok: true, result: { feedback, working: { feedback: workingFeedback } } })
})
