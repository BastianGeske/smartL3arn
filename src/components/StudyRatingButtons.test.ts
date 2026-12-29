import { expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import StudyRatingButtons from './StudyRatingButtons.vue'
import { t } from '../i18n'

it('marks a recommendation without selecting, focusing or emitting a rating', async () => {
  const wrapper = mount(StudyRatingButtons, { props: { recommendedRating: 0 } })
  expect(wrapper.findAll('.is-recommended')).toHaveLength(1)
  expect(wrapper.get('.is-recommended').text()).toContain(t('study.recommended'))
  expect(wrapper.get('.is-recommended').attributes('aria-pressed')).toBeUndefined()
  expect(wrapper.emitted('rate')).toBeUndefined()
  await wrapper.findAll('button')[2]!.trigger('click')
  expect(wrapper.emitted('rate')).toEqual([[2]])
  wrapper.unmount()
})
it('preserves intervals, shortcuts and disabled behavior with a recommendation', async () => {
  const wrapper = mount(StudyRatingButtons, { props: { intervals: ['1','2','3','4'], recommendedRating: 2, disabled: true } })
  expect(wrapper.findAll('strong')).toHaveLength(4)
  expect(wrapper.findAll('button').map(button => button.attributes('aria-keyshortcuts'))).toEqual(['1','2','3','4'])
  await wrapper.get('.is-recommended').trigger('click')
  await wrapper.get('.is-recommended').trigger('keydown', { key: '3' })
  expect(wrapper.emitted('rate')).toBeUndefined()
  wrapper.unmount()
})
it.each(['1', '2', '3', '4'])('rates once with %s while a rating button has focus', async key => {
  const wrapper = mount(StudyRatingButtons, { attachTo: document.body })
  const button = wrapper.get('button')
  button.element.focus()
  await button.trigger('keydown', { key })
  expect(wrapper.emitted('rate')).toEqual([[Number(key) - 1]])
  wrapper.unmount()
})
it.each([
  { ctrlKey: true }, { metaKey: true }, { altKey: true }, { shiftKey: true },
  { isComposing: true }, { repeat: true }, { key: 'Enter' }, { key: ' ' },
])('does not rate for an unrelated or modified key %j', async options => {
  const wrapper = mount(StudyRatingButtons)
  await wrapper.get('button').trigger('keydown', { key: '2', ...options })
  expect(wrapper.emitted('rate')).toBeUndefined()
  wrapper.unmount()
})
it('respects a previously handled key event', () => {
  const wrapper = mount(StudyRatingButtons)
  const event = new KeyboardEvent('keydown', { key: '2', bubbles: true, cancelable: true })
  event.preventDefault()
  wrapper.get('button').element.dispatchEvent(event)
  expect(wrapper.emitted('rate')).toBeUndefined()
  wrapper.unmount()
})
