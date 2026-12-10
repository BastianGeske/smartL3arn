import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { defineComponent, nextTick, ref } from 'vue'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { useWorkspace } from './useWorkspace'
import { emptyWorkspace, type WorkspaceContext } from '../domain/workspace/types'
const { load, save } = vi.hoisted(() => ({ load: vi.fn(), save: vi.fn() }))
vi.mock('../services/storage/workspaceStorage', () => ({ loadWorkspace: load, saveWorkspace: save }))
let wrapper: VueWrapper | undefined
beforeEach(() => { load.mockImplementation(async context => emptyWorkspace(context)); save.mockResolvedValue(undefined) })
afterEach(async () => { wrapper?.unmount(); await flushPromises(); vi.clearAllMocks() })
it('keeps edits on save failure and retries without losing them', async () => {
  const context = ref<WorkspaceContext>({ owner: 'failure-test', task: 'A', attempt: '0' })
  let state!: ReturnType<typeof useWorkspace>
  wrapper = mount(defineComponent({ setup() { state = useWorkspace(context); return () => null } }))
  await flushPromises(); expect(state.ready.value).toBe(true)
  state.document.value.notes = [{ kind: 'text', value: 'Do not lose this' }]
  save.mockRejectedValueOnce(new Error('quota'))
  await state.flush()
  expect(state.error.value).toBe(true)
  expect(state.document.value.notes[0]?.value).toBe('Do not lose this')
  await state.retry()
  expect(state.error.value).toBe(false)
  expect(save).toHaveBeenLastCalledWith(expect.objectContaining({ notes: [{ kind: 'text', value: 'Do not lose this' }] }))
})
it('blocks saving after a failed load and restores existing notes on retry', async () => {
  const context = ref<WorkspaceContext>({ owner: 'load-failure-test', task: 'A', attempt: '0' })
  const saved = { ...emptyWorkspace(context.value), notes: [{ kind: 'text' as const, value: 'Existing notes' }] }
  load.mockRejectedValueOnce(new Error('temporary read error')).mockResolvedValueOnce(saved)
  let state!: ReturnType<typeof useWorkspace>
  wrapper = mount(defineComponent({ setup() { state = useWorkspace(context); return () => null } }))
  await flushPromises()
  expect(state.error.value).toBe(true)
  expect(state.ready.value).toBe(false)
  state.document.value.notes = [{ kind: 'text', value: 'Unloaded placeholder edit' }]
  await state.flush()
  expect(save).not.toHaveBeenCalled()
  await state.retry()
  expect(load).toHaveBeenCalledTimes(2)
  expect(state.ready.value).toBe(true)
  expect(state.error.value).toBe(false)
  expect(state.document.value.notes).toEqual(saved.notes)
  state.document.value.notes.push({ kind: 'text', value: 'New note' })
  await state.flush()
  expect(save).toHaveBeenLastCalledWith(expect.objectContaining({ notes: [
    { kind: 'text', value: 'Existing notes' }, { kind: 'text', value: 'New note' },
  ] }))
})
it('does not apply a late load to the next question', async () => {
  let finish!: (value: unknown) => void
  load.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
  const context = ref<WorkspaceContext>({ owner: 'late-load', task: 'A', attempt: '0' })
  let state!: ReturnType<typeof useWorkspace>
  wrapper = mount(defineComponent({ setup() { state = useWorkspace(context); return () => null } }))
  await flushPromises()
  const old = { ...context.value }
  context.value = { ...old, task: 'B' }
  await nextTick(); await flushPromises()
  finish({ ...emptyWorkspace(old), notes: [{ kind: 'text', value: 'STALE NOTES' }] })
  await flushPromises()
  expect(state.document.value.context.task).toBe('B')
  expect(state.document.value.notes).toEqual([])
})
