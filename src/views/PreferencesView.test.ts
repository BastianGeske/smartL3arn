import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createPinia, disposePinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import PreferencesView from './PreferencesView.vue'
import { useSettingsStore } from '../stores/settings'
import { t } from '../i18n'

const native = vi.hoisted(() => ({ getAiStatus: vi.fn(), testOpenRouterConnection: vi.fn(), saveOpenRouterKey: vi.fn(), removeOpenRouterKey: vi.fn(), restoreBuildKey: vi.fn() }))
vi.mock('../services/ai', () => ({ getAiBridge: () => native }))
vi.mock('../services/native', () => ({ syncStatusBar: async () => undefined }))
let pinia: ReturnType<typeof createPinia>
let wrapper: VueWrapper | undefined
const scrollDescriptor = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollIntoView')
beforeEach(() => {
  localStorage.clear()
  for (const mock of Object.values(native)) mock.mockReset()
  native.getAiStatus.mockResolvedValue({ available: true, configured: false, credentialSource: null })
  pinia = createPinia()
  setActivePinia(pinia)
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: vi.fn() })
})
afterEach(() => {
  wrapper?.unmount(); wrapper = undefined
  disposePinia(pinia)
  vi.restoreAllMocks()
  if (scrollDescriptor) Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', scrollDescriptor)
  else Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView')
})
async function setup(hash = '') {
  const settings = useSettingsStore()
  const router = createRouter({ history: createMemoryHistory(), routes: [
    { path: '/preferences', component: PreferencesView },
    { path: '/smart', component: { template: '<div>Setup</div>' } },
    { path: '/usage', component: { template: '<div>Usage</div>' } },
  ] })
  await router.push('/preferences' + hash)
  wrapper = mount(PreferencesView, { attachTo: document.body, global: { plugins: [pinia, router], stubs: { AppBar: true, AppIcon: true } } })
  await flushPromises()
  return { settings, router }
}

test('connection testing requires an active key', async () => {
  await setup()
  expect(wrapper!.get<HTMLButtonElement>('.ai-test-connection').element.disabled).toBe(true)
  await wrapper!.get('.ai-test-connection').trigger('click')
  expect(native.testOpenRouterConnection).not.toHaveBeenCalled()
})

test('connection testing shows progress, prevents duplicate requests, and reports response time', async () => {
  let complete!: (value: { ok: boolean }) => void
  native.getAiStatus.mockResolvedValue({ available: true, configured: true, credentialSource: 'bundled' })
  native.testOpenRouterConnection.mockReturnValue(new Promise(resolve => { complete = resolve }))
  const { settings } = await setup()
  settings.setEvaluationMode('local')
  await wrapper!.get('#openrouter-key').setValue('unsaved-key')
  const button = wrapper!.get<HTMLButtonElement>('.ai-test-connection')
  await button.trigger('click')
  expect(button.element.disabled).toBe(true)
  expect(button.attributes('aria-busy')).toBe('true')
  expect(wrapper!.text()).toContain(t('ai.testingConnection'))
  expect(wrapper!.get<HTMLInputElement>('#openrouter-key').element.disabled).toBe(true)
  await button.trigger('click')
  expect(native.testOpenRouterConnection).toHaveBeenCalledTimes(1)
  expect(native.testOpenRouterConnection).toHaveBeenCalledWith()
  complete({ ok: true })
  await flushPromises()
  const message = wrapper!.findAll('[role="status"]').at(-1)!.text()
  expect(message).toMatch(/\d+ ms/)
  expect(message).toContain(t('ai.connectionSuccess', { ms: 0 }).split('0 ms')[0])
  expect(button.element.disabled).toBe(false)
  expect(settings.smartConfig.evaluationMode).toBe('local')
  expect(wrapper!.get<HTMLInputElement>('#openrouter-key').element.value).toBe('unsaved-key')
})

test.each([
  ['auth', 'ai.auth'], ['timeout', 'ai.timeout'], ['not-configured', 'ai.notConfigured'],
  ['invalid-response', 'ai.connectionFailed'],
] as const)('connection testing reports %s and allows retry', async (reason, message) => {
  native.getAiStatus.mockResolvedValue({ available: true, configured: true, credentialSource: 'stored' })
  native.testOpenRouterConnection.mockResolvedValue({ ok: false, reason })
  await setup()
  const button = wrapper!.get<HTMLButtonElement>('.ai-test-connection')
  await button.trigger('click'); await flushPromises()
  expect(wrapper!.findAll('[role="status"]').at(-1)!.text()).toBe(t(message))
  expect(button.element.disabled).toBe(false)
  native.testOpenRouterConnection.mockResolvedValue({ ok: true })
  await button.trigger('click'); await flushPromises()
  expect(wrapper!.text()).not.toContain(t(message))
  expect(native.testOpenRouterConnection).toHaveBeenCalledTimes(2)
})

test('a rejected connection request reports unavailability and releases the controls', async () => {
  native.getAiStatus.mockResolvedValue({ available: true, configured: true, credentialSource: 'stored' })
  native.testOpenRouterConnection.mockRejectedValue(new Error('PRIVATE_NETWORK_ERROR'))
  await setup()
  await wrapper!.get('.ai-test-connection').trigger('click'); await flushPromises()
  expect(wrapper!.text()).toContain(t('ai.unavailable'))
  expect(wrapper!.text()).not.toContain('PRIVATE_NETWORK_ERROR')
  expect(wrapper!.get<HTMLButtonElement>('.ai-test-connection').element.disabled).toBe(false)
})

test('AI management deep link focuses the section and returns to setup', async () => {
  await setup('#ai-settings')
  expect(document.activeElement).toBe(wrapper!.get('#ai-settings').element)
  expect(wrapper!.get('#ai-settings').element.scrollIntoView).toHaveBeenCalled()
  expect(wrapper!.find('a[href="/smart"]').exists()).toBe(true)
})

test('saving a key keeps the selected local evaluation mode', async () => {
  const { settings } = await setup()
  settings.setEvaluationMode('local')
  native.saveOpenRouterKey.mockResolvedValue({ ok: true })
  native.getAiStatus.mockResolvedValue({ available: true, configured: true, credentialSource: 'stored' })
  await wrapper!.get('#openrouter-key').setValue('test-key')
  await wrapper!.get('.ai-key-form').trigger('submit'); await flushPromises()
  expect(native.saveOpenRouterKey).toHaveBeenCalledWith('test-key')
  expect(settings.smartConfig.evaluationMode).toBe('local')
  expect(wrapper!.get<HTMLInputElement>('#openrouter-key').element.value).toBe('')
  expect(wrapper!.text()).toContain(t('ai.saved'))
})

test('removing the last key falls back to local evaluation', async () => {
  native.getAiStatus.mockResolvedValue({ available: true, configured: true, credentialSource: 'stored' })
  const { settings } = await setup()
  settings.setEvaluationMode('openrouter')
  native.removeOpenRouterKey.mockResolvedValue({ ok: true })
  native.getAiStatus.mockResolvedValue({ available: true, configured: false, credentialSource: null })
  const remove = wrapper!.findAll('button').find(button => button.text() === t('ai.removeKey'))!
  await remove.trigger('click'); await flushPromises()
  expect(settings.smartConfig.evaluationMode).toBe('local')
})

test('a status failure hides key controls and reports unavailability', async () => {
  native.getAiStatus.mockRejectedValue(new Error('PRIVATE_ERROR'))
  await setup()
  expect(wrapper!.find('#openrouter-key').exists()).toBe(false)
  expect(wrapper!.text()).toContain(t('ai.unavailable'))
  expect(wrapper!.text()).not.toContain('PRIVATE_ERROR')
})

test('a status refresh failure after saving a key is reported and releases the controls', async () => {
  await setup()
  native.saveOpenRouterKey.mockResolvedValue({ ok: true })
  native.getAiStatus.mockRejectedValue(new Error('PRIVATE_STATUS_ERROR'))
  await wrapper!.get('#openrouter-key').setValue('test-key')
  await wrapper!.get('.ai-key-form').trigger('submit'); await flushPromises()
  expect(wrapper!.text()).toContain(t('ai.unavailable'))
  expect(wrapper!.text()).not.toContain('PRIVATE_STATUS_ERROR')
  expect(wrapper!.get<HTMLInputElement>('#openrouter-key').element.disabled).toBe(false)
})
