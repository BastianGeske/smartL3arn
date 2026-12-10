import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import GenerationEditor from './GenerationEditor.vue'
import type { TaskDefinition } from '../domain/types'
import { ref, defineComponent } from 'vue'

describe('generation editor', () => {
  it('configures ranges, expressions and preview and reports invalid expressions', async () => {
    const task = ref<Extract<TaskDefinition, { kind: 'calculation' }>>({ kind: 'calculation', answer: { kind: 'number', value: '0' } })
    const wrapper = mount(defineComponent({ components: { GenerationEditor }, setup: () => ({ task }), template: '<GenerationEditor v-model="task" front="{a}+1" />' }))
    await wrapper.get('input[type="checkbox"]').setValue(true)
    expect(task.value.generation?.parameters.a).toEqual({ min: 1, max: 10 })
    const expression = wrapper.get('input[maxlength="500"]')
    await expression.setValue('a+1')
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    await wrapper.findAll('input[type="number"]')[0]!.setValue(5)
    expect(task.value.generation?.parameters.a?.min).toBe(5)
    await expression.setValue('unknown+1')
    expect(wrapper.find('[role="alert"]').exists()).toBe(true)
    await wrapper.get('input[type="checkbox"]').setValue(false)
    expect(task.value.generation).toBeUndefined()
  })
})
