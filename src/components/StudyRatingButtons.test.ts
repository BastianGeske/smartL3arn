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
  expect(wrapper.emitted('rate')).toBeUndefined()
  wrapper.unmount()
})
