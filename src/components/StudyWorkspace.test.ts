import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { IDBFactory } from 'fake-indexeddb'
import StudyWorkspace from './StudyWorkspace.vue'
import { emptyWorkspace } from '../domain/workspace/types'
import { loadWorkspace, saveWorkspace } from '../services/storage/workspaceStorage'
import { t } from '../i18n'
const { evaluate, status } = vi.hoisted(() => ({ evaluate: vi.fn(), status: vi.fn() }))
vi.mock('../services/ai', () => ({ getAiBridge: () => ({ evaluateAnswer: evaluate, getAiStatus: status }) }))
let wrapper: VueWrapper<InstanceType<typeof StudyWorkspace>> | undefined
const context = { owner: 'owner', task: 'task', attempt: '0' }
async function view(extra = {}) {
  wrapper = mount(StudyWorkspace, { props: { context, ...extra }, slots: { default: '<p>Question remains visible</p>' }, global: { stubs: { WorkingSteps: true, WorkspaceDrawing: true, AppIcon: true } } })
  await vi.waitFor(() => expect(wrapper!.text()).toContain(t('workspace.saved')))
  return wrapper
}
function button(label: string) { return wrapper!.findAll('button').find(b => b.text() === label)! }
beforeEach(() => {
  globalThis.indexedDB = new IDBFactory(); localStorage.clear(); localStorage.setItem('workspace.open', 'true')
  evaluate.mockReset(); status.mockReset(); status.mockResolvedValue({ available: true, configured: true })
})
afterEach(async () => { await wrapper?.vm.flush(); wrapper?.unmount(); await flushPromises() })
it('requires explicit replacement and preserves the selected answer target', async () => {
  await view({ targets: [{ id: 'n', label: 'Numerator', current: '7' }, { id: 'd', label: 'Denominator', current: '2' }] })
  await button(t('workspace.calculator')).trigger('click')
  await wrapper!.find('input[maxlength="500"]').setValue('2+2')
  await wrapper!.find('form').trigger('submit')
  await wrapper!.find('select').setValue('d')
  await button(t('workspace.toAnswer')).trigger('click')
  expect(wrapper!.emitted('insert')).toBeUndefined()
  await button(t('workspace.confirmReplace')).trigger('click')
  expect(wrapper!.emitted('insert')).toEqual([['d', '4']])
})
it('sends only explicitly adopted working steps for feedback', async () => {
  await saveWorkspace({ ...emptyWorkspace(context), notes: [{ kind: 'text', value: 'PRIVATE' }], working: [{ kind: 'math', value: '2+2=4' }] })
  evaluate.mockResolvedValue({ ok: true, result: { verdict: 'incorrect', feedback: 'Explain the addition.' } })
  await view({ workingEnabled: true, evaluation: { title: 'Math', question: '2+2?', task: { kind: 'calculation', answer: { kind: 'number', value: '4' } }, answer: '4' } })
  await wrapper!.vm.evaluateWorking()
  expect(evaluate).toHaveBeenCalledWith(expect.objectContaining({ evaluationScope: 'working', userWorking: '\\[2+2=4\\]', userAnswer: '4' }))
  expect(JSON.stringify(evaluate.mock.calls)).not.toContain('PRIVATE')
  expect(wrapper!.text()).toContain('Explain the addition.')
})
it('ignores delayed feedback after moving to another question', async () => {
  await saveWorkspace({ ...emptyWorkspace(context), working: [{ kind: 'text', value: 'First working' }] })
  let finish!: (value: unknown) => void
  evaluate.mockImplementation(() => new Promise(resolve => { finish = resolve }))
  await view({ workingEnabled: true, evaluation: { title: 'Math', question: '2+2?', task: { kind: 'calculation', answer: { kind: 'number', value: '4' } }, answer: '4' } })
  const pending = wrapper!.vm.evaluateWorking()
  await vi.waitFor(() => expect(evaluate).toHaveBeenCalled())
  await wrapper!.setProps({ context: { ...context, task: 'another' } })
  finish({ ok: true, result: { verdict: 'correct', feedback: 'STALE FEEDBACK' } })
  await pending
  expect(wrapper!.text()).not.toContain('STALE FEEDBACK')
})
it('stores rapid edits under the original question before loading the next', async () => {
  await view()
  const notes = wrapper!.findComponent({ name: 'WorkingSteps' })
  notes.vm.$emit('update:modelValue', [{ kind: 'text', value: 'Question A notes' }])
  await wrapper!.setProps({ context: { ...context, task: 'B' } })
  await wrapper!.vm.flush()
  await vi.waitFor(async () => expect((await loadWorkspace(context)).notes[0]?.value).toBe('Question A notes'))
  expect((await loadWorkspace({ ...context, task: 'B' })).notes).toEqual([])
})
it('reports AI failure while retaining working and not emitting answer changes', async () => {
  await saveWorkspace({ ...emptyWorkspace(context), working: [{ kind: 'text', value: 'Keep this' }] })
  status.mockResolvedValue({ available: false, configured: false })
  await view({ workingEnabled: true, evaluation: { title: 'Math', question: '2+2?', task: { kind: 'calculation', answer: { kind: 'number', value: '4' } }, answer: '4' } })
  await wrapper!.vm.evaluateWorking()
  expect(wrapper!.text()).toContain(t('workspace.notEvaluated'))
  expect(evaluate).not.toHaveBeenCalled()
  expect(wrapper!.emitted('insert')).toBeUndefined()
  expect((await loadWorkspace(context)).working[0]?.value).toBe('Keep this')
})
