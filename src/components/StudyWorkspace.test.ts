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
it.each(['success', 'failure'])('ignores delayed AI %s after the answer changes', async outcome => {
  await saveWorkspace({ ...emptyWorkspace(context), working: [{ kind: 'text', value: '2+2=4' }] })
  let finish!: (value: unknown) => void
  evaluate.mockImplementation(() => new Promise(resolve => { finish = resolve }))
  const evaluation = { title: 'Math', question: '2+2?', task: { kind: 'calculation' as const, answer: { kind: 'number' as const, value: '4' } }, answer: '4' }
  await view({ workingEnabled: true, evaluation })
  const pending = wrapper!.vm.evaluateWorking()
  await vi.waitFor(() => expect(evaluate).toHaveBeenCalled())
  await wrapper!.setProps({ evaluation: { ...evaluation, answer: '5' } })
  finish(outcome === 'success' ? { ok: true, result: { verdict: 'correct', feedback: 'STALE FEEDBACK' } } : { ok: false })
  await pending
  expect(wrapper!.text()).not.toContain('STALE FEEDBACK')
  expect(wrapper!.text()).not.toContain(t('workspace.notEvaluated'))
  expect((await loadWorkspace(context)).feedback).toBeUndefined()
  expect(button(t('workspace.checkWorking')).attributes('disabled')).toBeUndefined()
})
it('retries loading before enabling the notes editor', async () => {
  const notes = [{ kind: 'text' as const, value: 'Existing notes' }]
  await saveWorkspace({ ...emptyWorkspace(context), notes })
  const open = vi.spyOn(indexedDB, 'open').mockImplementationOnce(() => { throw new Error('temporary read error') })
  try {
    wrapper = mount(StudyWorkspace, { props: { context }, global: { stubs: { WorkingSteps: true, WorkspaceDrawing: true, AppIcon: true } } })
    await vi.waitFor(() => expect(wrapper!.find('[role="alert"]').exists()).toBe(true))
    expect(wrapper.findComponent({ name: 'WorkingSteps' }).exists()).toBe(false)
    await button(t('workspace.retry')).trigger('click')
    await vi.waitFor(() => expect(wrapper!.findComponent({ name: 'WorkingSteps' }).exists()).toBe(true))
    expect(wrapper.findComponent({ name: 'WorkingSteps' }).props('modelValue')).toEqual(notes)
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect((await loadWorkspace(context)).notes).toEqual(notes)
  } finally { open.mockRestore() }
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

it('resizes from a captured divider using the visible width and available space', async () => {
  let reportSize!: (width: number) => void
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback: ResizeObserverCallback) { reportSize = width => callback([{ contentRect: { width } } as ResizeObserverEntry], this as unknown as ResizeObserver) }
    observe() { reportSize(1000) }
    disconnect() {}
  })
  try {
    localStorage.setItem('workspace.width', '640')
    await view()
    const handle = wrapper!.find('[role="separator"]')
    expect(wrapper!.find('input[type="range"]').exists()).toBe(false)
    expect(handle.attributes('aria-valuenow')).toBe('616')
    expect(handle.attributes('aria-valuemax')).toBe('616')
    const capture = vi.fn()
    ;(handle.element as HTMLElement).setPointerCapture = capture
    async function pointer(type: string, x: number) {
      const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, button: 0 })
      Object.defineProperties(event, { pointerId: { value: 7 }, pointerType: { value: 'mouse' } })
      handle.element.dispatchEvent(event)
      await wrapper!.vm.$nextTick()
    }
    await pointer('pointerdown', 400)
    expect(capture).toHaveBeenCalledWith(7)
    await pointer('pointermove', 420)
    expect(handle.attributes('aria-valuenow')).toBe('596')
    await pointer('pointermove', 300)
    expect(handle.attributes('aria-valuenow')).toBe('616')
    await pointer('pointerup', 300)
    await pointer('pointermove', 500)
    expect(handle.attributes('aria-valuenow')).toBe('616')
    expect(wrapper!.classes()).not.toContain('is-resizing')
  } finally { vi.unstubAllGlobals() }
})

it('offers keyboard resizing and keeps a saved preference when the viewport narrows', async () => {
  let reportSize!: (width: number) => void
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback: ResizeObserverCallback) { reportSize = width => callback([{ contentRect: { width } } as ResizeObserverEntry], this as unknown as ResizeObserver) }
    observe() { reportSize(1200) }
    disconnect() {}
  })
  try {
    await view()
    const handle = wrapper!.find('[role="separator"]')
    await handle.trigger('keydown', { key: 'ArrowLeft' })
    expect(handle.attributes('aria-valuenow')).toBe('440')
    await handle.trigger('keydown', { key: 'Home' })
    expect(handle.attributes('aria-valuenow')).toBe('360')
    await handle.trigger('keydown', { key: 'End' })
    expect(handle.attributes('aria-valuenow')).toBe('640')
    reportSize(800); await wrapper!.vm.$nextTick()
    expect(handle.attributes('aria-valuenow')).toBe('416')
    expect(localStorage.getItem('workspace.width')).toBe('640')
    reportSize(700); await wrapper!.vm.$nextTick()
    expect(wrapper!.find('[role="separator"]').exists()).toBe(false)
    reportSize(1200); await wrapper!.vm.$nextTick()
    expect(wrapper!.find('[role="separator"]').attributes('aria-valuenow')).toBe('640')
  } finally { vi.unstubAllGlobals() }
})
