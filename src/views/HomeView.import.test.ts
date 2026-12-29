import { BrowserStorage } from '../services/storage/browserStorage'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createPinia, disposePinia, setActivePinia } from 'pinia'
import { createRouter, createMemoryHistory } from 'vue-router'
import { mount, flushPromises, type VueWrapper } from '@vue/test-utils'
import HomeView from './HomeView.vue'
import { t } from '../i18n'
import { useLibraryStore } from '../stores/library'
import { useUiStore } from '../stores/ui'
let pinia: ReturnType<typeof createPinia>, wrapper: VueWrapper
beforeEach(async () => {
  localStorage.clear(); delete window.smartL3arn
  pinia = createPinia(); setActivePinia(pinia)
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', name: 'home', component: HomeView }, { path: '/deck/:deckId', name: 'browse', component: { template: '<div />' } }] })
  await router.push('/'); await router.isReady()
  wrapper = mount(HomeView, { global: { plugins: [pinia, router], stubs: { AppBar: true, AppMenu: { template: '<div><slot /></div>' } } } })
})
afterEach(() => { wrapper.unmount(); disposePinia(pinia); vi.restoreAllMocks() })
async function importFile(content: string) {
  const input = wrapper.get('input[accept=".json"]')
  Object.defineProperty(input.element, 'files', { configurable: true, value: [new File([content], 'deck.json')] })
  await input.trigger('change'); await flushPromises()
}
const payload = () => JSON.stringify({ name: 'Quality', cards: [{ id: 'bool', front: 'Fact?', back: 'No', task: { kind: 'true_false', correct: false } }] })
it('keeps malformed JSON as a technical error and shows quality guidance only after a successful save', async () => {
  const library = useLibraryStore(), ui = useUiStore()
  await importFile('{bad-json')
  expect(ui.notifications.at(-1)?.key).toBe('import.parseError')
  expect(library.decks).toHaveLength(0)
  expect(wrapper.find('.import-quality-summary').exists()).toBe(false)
  await importFile(payload())
  expect(library.decks).toHaveLength(1)
  await vi.waitFor(() => expect(wrapper.find('.import-quality-summary').exists()).toBe(true))
  await wrapper.get('.quality-card-link').trigger('click')
  expect(ui.cardEditor).toEqual({ deckId: library.decks[0]!.id, cardId: 'bool' })
})
it('does not report or retain a deck whose import could not be persisted', async () => {
  vi.spyOn(BrowserStorage.prototype, 'save').mockImplementation(() => { throw new Error('Quota exceeded') })
  await importFile(payload())
  expect(useLibraryStore().decks).toHaveLength(0)
  expect(wrapper.find('.import-quality-summary').exists()).toBe(false)
  expect(useUiStore().notifications.some(notification => notification.key === 'import.decks')).toBe(false)
})
it('offers create/import before the deck list when the library is empty', async () => {
  expect(wrapper.find('.review-empty-actions').exists()).toBe(true)
  await wrapper.get('.review-empty-actions button').trigger('click')
  expect(useUiStore().deckEditor).toEqual({ deckId: null })
  await importFile(payload())
  expect(wrapper.find('.review-empty-actions').exists()).toBe(false)
  expect(wrapper.get('.review-mode-bar').findAll('a,button')).toHaveLength(3)
})

it('distinguishes an empty library, empty decks and completed reviews', async () => {
  expect(wrapper.get('.page-subtitle').text()).toBe(t('review.empty'))
  await importFile(payload())
  const library = useLibraryStore()
  library.decks[0]!.cards[0]!.dueDate = '2999-01-01'
  await flushPromises()
  expect(wrapper.get('.page-subtitle').text()).toBe(t('library.complete'))
  library.decks[0]!.cards = []
  await flushPromises()
  expect(wrapper.get('.page-subtitle').text()).toBe(t('review.noCards'))
})

it('shows Today for due cards even when no future review date exists', async () => {
  const library = useLibraryStore()
  const deck = await library.createDeck('Due')
  await library.addCard(deck.id, 'Question', 'Answer')
  await flushPromises()
  const metric = wrapper.findAll('.summary-item').at(-1)!
  expect(metric.text()).toContain(t('library.reviewToday'))
  expect(metric.text()).not.toContain(t('library.clear'))
})

it('shows a future review date and a neutral state for an empty library', async () => {
  expect(wrapper.findAll('.summary-item').at(-1)!.text()).toContain(t('library.notScheduled'))
  const library = useLibraryStore()
  const created = await library.createDeck('Future')
  const deck = library.deckById(created.id)!
  await library.addCard(deck.id, 'Question', 'Answer')
  deck.cards[0]!.dueDate = '2099-01-02'
  await flushPromises()
  const { formatDateLabel } = await import('../domain/dates')
  expect(wrapper.findAll('.summary-item').at(-1)!.text()).toContain(formatDateLabel('2099-01-02'))
})

it('keeps the existing best-streak metric when review history exists', async () => {
  const created = await useLibraryStore().createDeck('History')
  const deck = useLibraryStore().deckById(created.id)!
  deck.sessions = [{ date: '2026-01-01', reviewed: 1, again: 0, hard: 0, good: 1, easy: 0 }]
  await flushPromises()
  expect(wrapper.findAll('.summary-item').at(-1)!.text()).toContain(t('library.bestStreak'))
})
