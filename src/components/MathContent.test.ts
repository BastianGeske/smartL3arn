import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import MathContent from './MathContent.vue'

vi.mock('./CodeBlock.vue', async () => {
  const { h, defineComponent } = await import('vue')
  return { default: defineComponent({ props: ['text', 'language'], setup: props => () => h('pre', { class: 'code-example' }, props.text) }) }
})

describe('mixed prose, formulas and code', () => {
  it('keeps code literal while rendering surrounding math and emphasis', async () => {
    const code = 'const price = "$x$";\n  const html = "<img src=x onerror=alert(1)>";\n// **literal**'
    const wrapper = mount(MathContent, { props: { text: '**Frage** \\(x+1\\)\n\n```typescript\n' + code + '\n```\nAntwort', formatBold: true } })
    await vi.waitFor(() => expect(wrapper.find('.code-example').exists()).toBe(true))
    expect(wrapper.get('.code-example').text()).toBe(code)
    expect(wrapper.findAll('.katex')).toHaveLength(1)
    expect(wrapper.findAll('strong')).toHaveLength(1)
    expect(wrapper.find('img').exists()).toBe(false)
    expect(wrapper.text()).toContain('Antwort')
    wrapper.unmount()
  })
  it('renders existing unmarked code and updates it when moving to another card', async () => {
    const wrapper = mount(MathContent, { props: { text: 'Ausgabe?\n\nint x = 1;\nSerial.println(x);' } })
    await vi.waitFor(() => expect(wrapper.find('.code-example').exists()).toBe(true))
    expect(wrapper.get('.code-example').text()).toBe('int x = 1;\nSerial.println(x);')
    await wrapper.setProps({ text: 'Nur Text.' })
    expect(wrapper.find('.code-example').exists()).toBe(false)
    expect(wrapper.text()).toBe('Nur Text.')
    wrapper.unmount()
  })
})
