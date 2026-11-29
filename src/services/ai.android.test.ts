import { beforeEach, expect, it, vi } from 'vitest'
import { getAiBridge } from './ai'
const { native, platform } = vi.hoisted(() => ({
  platform: vi.fn(() => 'android'),
  native: { getAiStatus: vi.fn(), evaluateCriteria: vi.fn(), evaluateAnswer: vi.fn(), restoreBuildKey: vi.fn(),
    testOpenRouterConnection: vi.fn(), removeOpenRouterKey: vi.fn(), saveOpenRouterKey: vi.fn(), getApiUsage: vi.fn(), getAiDiagnostics: vi.fn() },
}))
vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: platform }, registerPlugin: () => native }))
beforeEach(() => {
  vi.clearAllMocks(); delete window.smartL3arn; platform.mockReturnValue('android')
  native.getAiStatus.mockResolvedValue({ available: true, configured: true, model: 'test/model', credentialSource: 'bundled' })
})
const input = { deckName: 'Coding', question: 'Implement the behavior', referenceAnswer: 'return value + 1',
  userAnswer: '  return value + 1\n', answerFormat: 'code' as const, codeLanguage: 'JavaScript',
  criteria: [{ id: 'behavior', description: 'Adds one' }] }
it('sends the shared rubric request to Android without exposing a key or altering code', async () => {
  native.evaluateCriteria.mockResolvedValue({ ok: true, body: { choices: [{ message: { content: JSON.stringify({ criteria: [{ id: 'behavior', status: 'satisfied', reason: 'Adds one.' }] }) } }] } })
  const result = await getAiBridge()!.evaluateCriteria!(input)
  expect(result.ok).toBe(true)
  const sent = native.evaluateCriteria.mock.calls[0]![0]
  expect(sent.request.model).toBe('test/model')
  expect(sent.request.max_tokens).toBe(4096)
  expect(JSON.parse(sent.request.messages[1].content).learner_answer).toBe(input.userAnswer)
  expect(sent.request.response_format.json_schema.name).toBe('learning_objective_evidence')
  expect(sent).not.toHaveProperty('apiKey')
})
it('rejects invalid criteria before requesting inference', async () => {
  expect(await getAiBridge()!.evaluateCriteria!({ ...input, criteria: [] })).toEqual({ ok: false, reason: 'invalid-input' })
  expect(native.evaluateCriteria).not.toHaveBeenCalled()
})
it('restores the native build key without passing key material through the renderer', async () => {
  native.restoreBuildKey.mockResolvedValue({ ok: true })
  expect(await getAiBridge()!.restoreBuildKey!()).toEqual({ ok: true })
  expect(native.restoreBuildKey).toHaveBeenCalledWith()
})
it('keeps the browser on local evaluation', () => {
  platform.mockReturnValue('web')
  expect(getAiBridge()).toBeUndefined()
})
