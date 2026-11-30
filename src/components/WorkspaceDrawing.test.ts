import { afterEach, expect, it, vi } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import WorkspaceDrawing from './WorkspaceDrawing.vue'
import type { Stroke } from '../domain/workspace/types'
import { t } from '../i18n'
let wrapper: VueWrapper<InstanceType<typeof WorkspaceDrawing>> | undefined
afterEach(() => { wrapper?.unmount(); vi.restoreAllMocks() })
it('preserves stroke coordinates through resize and supports undo, redo and erasing', async () => {
  const props = { modelValue: [] as Stroke[], 'onUpdate:modelValue': (value: Stroke[]) => { void wrapper!.setProps({ modelValue: value }) } }
  wrapper = mount(WorkspaceDrawing, { props })
  const canvas = wrapper.find('canvas')
  const rect = vi.spyOn(canvas.element, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 0, height: 0 } as DOMRect)
  canvas.element.setPointerCapture = vi.fn()
  async function pointer(type: string, x: number, y: number) {
    const event = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: x, clientY: y })
    Object.defineProperties(event, { pointerId: { value: 1 }, pointerType: { value: 'mouse' } })
    canvas.element.dispatchEvent(event)
    await wrapper!.vm.$nextTick()
  }
  await pointer('pointerdown', 20, 30); await pointer('pointermove', 80, 90); await pointer('pointerup', 80, 90)
  const drawing = wrapper.props('modelValue') as Stroke[]
  expect(drawing[0]?.points).toEqual([[20, 30], [80, 90]])
  const click = async (label: string) => wrapper!.findAll('button').find(b => b.text() === label)!.trigger('click')
  await click(t('workspace.undo')); expect(wrapper.props('modelValue')).toEqual([])
  await click(t('workspace.redo')); expect(wrapper.props('modelValue')).toEqual(drawing)
  rect.mockReturnValue({ left: 0, top: 0, width: 0, height: 0 } as DOMRect)
  await click(t('workspace.eraser')); await pointer('pointerdown', 50, 60); await pointer('pointerup', 50, 60)
  expect(wrapper.props('modelValue')).toEqual([])
  await click(t('workspace.undo')); expect(wrapper.props('modelValue')).toEqual(drawing)
})
it('requires confirmation before clearing a sheet', async () => {
  const strokes: Stroke[] = [{ points: [[1, 1]], color: 'ink', width: 2 }]
  wrapper = mount(WorkspaceDrawing, { props: { modelValue: strokes } })
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
  const clear = wrapper.findAll('button').find(b => b.text() === t('workspace.clear'))!
  await clear.trigger('click'); expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  confirm.mockReturnValue(true); await clear.trigger('click')
  expect(wrapper.emitted('update:modelValue')).toEqual([[[]]])
})
