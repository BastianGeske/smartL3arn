import { BrowserStorage } from '../services/storage/browserStorage'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createPinia, disposePinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import SmartStudyView from './SmartStudyView.vue'
import { useLibraryStore } from '../stores/library'
import { useSettingsStore } from '../stores/settings'
import { useSmartStudyStore } from '../stores/smartStudy'
import { PRACTICE_DELAY_MS } from '../domain/study/practice'
import { t } from '../i18n'
import { createCard } from '../domain/importExport'

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true } }))
vi.mock('../services/ai', () => ({ getAiBridge: () => undefined }))
vi.mock('../services/native', () => ({ syncStatusBar: async () => undefined }))

let pinia: ReturnType<typeof createPinia>
let smart: ReturnType<typeof useSmartStudyStore>
let wrapper: VueWrapper | undefined

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
  vi.setSystemTime(new Date('2026-11-10T12:00:00'))
  localStorage.clear()
  pinia = createPinia()
  setActivePinia(pinia)
  const library = useLibraryStore()
  const deck = await library.createDeck('Cooldown')
  await library.addCard(deck.id, 'Question', 'Answer')
  const settings = useSettingsStore()
  settings.smartConfig.deckIds = [deck.id]
  settings.smartConfig.duration = 0
  settings.smartConfig.evaluationMode = 'local'
  settings.smartConfig.techniques.typeRecall = false
  smart = useSmartStudyStore()
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  disposePinia(pinia)
  vi.useRealTimers()
  vi.restoreAllMocks()
})

async function mountView() {
  const router = createRouter({ history: createMemoryHistory(), routes: [
    { path: '/', component: { template: '<div>Library</div>' } },
    { path: '/smart', name: 'smart-setup', component: { template: '<div>Setup</div>' } },
    { path: '/smart/session', component: SmartStudyView },
  ] })
  await router.push('/smart/session')
  wrapper = mount(SmartStudyView, { attachTo: document.body, global: {
    plugins: [pinia, router],
    stubs: {
      AppIcon: true, StudyCardBody: true,
      SmartCardMeta: true, WorkingSteps: true, MathContent: true,
    },
  } })
  await flushPromises()
}

async function finishLastCard(rating: 0 | 1) {
  await smart.start()
  await mountView()
  smart.reveal()
  await smart.rate(rating)
  await flushPromises()
  expect(smart.isDone).toBe(true)
}

it.each([0, 1] as const)('offers another session when the final rating %s cooldown expires', async rating => {
  await finishLastCard(rating)
  const savedDeck = JSON.stringify(useLibraryStore().decks[0])
  const availableAt = smart.availability.nextPracticeAt!
  const availabilityMessage = t('study.availableAfter', { time: new Date(availableAt).toLocaleString() })
  expect(wrapper!.text()).toContain(availabilityMessage)
  expect(wrapper!.find('.smart-done-actions .btn-smart').exists()).toBe(false)

  await vi.advanceTimersByTimeAsync(PRACTICE_DELAY_MS - 1)
  expect(wrapper!.find('.smart-done-actions .btn-smart').exists()).toBe(false)
  await vi.advanceTimersByTimeAsync(1)
  expect(wrapper!.text()).not.toContain(availabilityMessage)
  expect(smart.availability.nextPracticeAt).toBeNull()
  const nextButton = wrapper!.get('.smart-done-actions .btn-smart')
  expect(nextButton.text()).toContain(t('smart.newSession'))
  expect(JSON.stringify(useLibraryStore().decks[0])).toBe(savedDeck)
  expect(smart.session!.timeUp).toBe(false)

  await nextButton.trigger('click')
  await flushPromises()
  expect(smart.isDone).toBe(false)
  expect(smart.currentItem?.purpose).toBe('relearning')
  expect(smart.session!.sessionStats.reviewed).toBe(0)
  // Only the new session timer remains; the completion refresh was removed.
  expect(vi.getTimerCount()).toBe(1)
})

it('cleans up completion refreshes when leaving the view', async () => {
  await finishLastCard(0)
  expect(vi.getTimerCount()).toBe(1)
  wrapper!.unmount()
  wrapper = undefined
  expect(vi.getTimerCount()).toBe(0)
})

it('does not restart a completed Pomodoro session timer when reopening the view', async () => {
  useSettingsStore().smartConfig.duration = 25
  await finishLastCard(0)
  const savedSession = JSON.stringify(smart.session)
  wrapper!.unmount()
  wrapper = undefined
  await vi.advanceTimersByTimeAsync(26 * 60_000)
  await mountView()
  await vi.advanceTimersByTimeAsync(500)
  expect(smart.isDone).toBe(true)
  expect(smart.isBreak).toBe(false)
  expect(JSON.stringify(smart.session)).toBe(savedSession)
  expect(wrapper!.find('.smart-done-actions .btn-smart').exists()).toBe(true)
  expect(vi.getTimerCount()).toBe(1)
})

it('keeps the Pomodoro break timer separate from completion refreshes', async () => {
  useSettingsStore().smartConfig.duration = 25
  await smart.start()
  await mountView()
  await vi.advanceTimersByTimeAsync(25 * 60_000)
  expect(smart.isBreak).toBe(true)
  expect(smart.isDone).toBe(false)
  expect(document.activeElement).toBe(wrapper!.get('.smart-break-screen h1').element)
  const back = wrapper!.get('.smart-done-actions button:last-child')
  ;(back.element as HTMLButtonElement).focus()
  expect(vi.getTimerCount()).toBe(1)
  await vi.advanceTimersByTimeAsync(7 * 60_000)
  expect(smart.session!.breakDone).toBe(true)
  expect(document.activeElement).toBe(back.element)
  expect(vi.getTimerCount()).toBe(0)
})

it('restarts a dormant queue when its original matching card was replaced by individual cards', async () => {
  const library = useLibraryStore(), deck = library.decks[0]!
  const source = await library.addCard(deck.id, 'Ordne zu.', 'A → 1\nB → 2', { kind: 'matching', pairs: [{ id: 'a', left: 'A', right: '1' }, { id: 'b', left: 'B', right: '2' }] })
  await smart.start()
  expect(smart.session!.queue.some(item => item.cardId === source!.id)).toBe(true)
  smart.reveal()
  await smart.rate(3)
  const previousStats = { ...smart.session!.sessionStats }
  smart.stopTimer()
  const cards = await library.splitMatchingCard(deck.id, source!.id, [{ pairId: 'a', selected: true, front: 'What matches A?', back: '1' }, { pairId: 'b', selected: true, front: 'What matches B?', back: '2' }], true)
  await mountView()
  await vi.waitFor(() => expect(smart.session!.queue.some(item => item.cardId === source!.id)).toBe(false))
  expect(smart.session!.queue.map(item => item.cardId)).toEqual(expect.arrayContaining(cards.map(card => card.id)))
  expect(smart.currentCard).toBeDefined()
  expect(library.deckById(deck.id)!.sessions).toHaveLength(1)
  expect(library.deckById(deck.id)!.sessions![0]).toMatchObject({ ...previousStats, smart: true })
  expect(smart.session!.sessionStats.reviewed).toBe(0)
})

it('resumes a large intact queue with one index pass per deck', async () => {
  const library = useLibraryStore()
  const deck = library.decks[0]!
  deck.cards = Array.from({ length: 10_000 }, (_, index) => createCard(`Q${index}`, 'Answer'))
  await smart.start()
  smart.session!.index = 3
  smart.session!.sessionStats.reviewed = 3
  const previous = smart.session
  const start = vi.spyOn(smart, 'start')
  const map = vi.spyOn(deck.cards, 'map')
  const some = vi.spyOn(deck.cards, 'some')
  await mountView()
  expect(start).not.toHaveBeenCalled()
  expect(smart.session).toBe(previous)
  expect(smart.session!.index).toBe(3)
  expect(smart.session!.sessionStats.reviewed).toBe(3)
  expect(map).toHaveBeenCalledOnce()
  expect(some).not.toHaveBeenCalled()
})

it('checks card IDs within their own deck', async () => {
  const library = useLibraryStore()
  const deck = library.decks[0]!
  const other = await library.createDeck('Other')
  await library.addCard(other.id, 'Other', 'Answer')
  other.cards[0]!.id = deck.cards[0]!.id
  await library.addCard(other.id, 'Remaining', 'Answer')
  useSettingsStore().smartConfig.deckIds = [deck.id, other.id]
  await smart.start()
  const previous = smart.session
  deck.cards = []
  await mountView()
  await vi.waitFor(() => expect(smart.session && smart.session !== previous).toBe(true))
  expect(smart.session!.queue.every(item => item.deckId === other.id)).toBe(true)
  expect(library.deckById(deck.id)!.sessions || []).toHaveLength(0)
})

it.each(['draft', 'reviewed'] as const)('resets a paused %s response after a same-ID task replacement', async phase => {
  useSettingsStore().smartConfig.techniques.typeRecall = true
  const library = useLibraryStore(), deck = library.decks[0], card = deck.cards[0]
  await library.updateCard(deck.id, card.id, { front: 'True?', back: 'Yes', task: { kind: 'true_false', correct: true } })
  await smart.start()
  smart.setResponse({ kind: 'boolean', value: true })
  if (phase === 'reviewed') await smart.checkAnswer()
  smart.stopTimer()
  const { supplementSource } = await import('../domain/jsonSupplement')
  await library.applyJsonSupplement(deck.id, [{ id: card.id, front: 'Order these', task: {
    kind: 'ordering', items: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }], correctOrder: ['a', 'b'],
  } }], supplementSource(deck))
  await mountView()
  expect(smart.session).toMatchObject({ phase: 'asking', response: { kind: 'order' }, typedAnswer: '', evaluation: null })
  expect(smart.currentCard!.id).toBe(card.id)
  expect(wrapper!.findAll('.task-ordering li')).toHaveLength(2)
})

async function showResult(verdict: 'correct' | 'incorrect', elaboration = '') {
  const settings = useSettingsStore()
  settings.smartConfig.techniques.typeRecall = true
  settings.smartConfig.techniques.whyPrompt = true
  await smart.start()
  await mountView()
  smart.session!.typedAnswer = 'Meine eingereichte Antwort'
  smart.session!.elaboration = elaboration
  smart.session!.evaluation = { source: 'openrouter', verdict, feedback: 'Ein konkreter Vergleich mit der Musterantwort.' }
  smart.session!.phase = 'reviewing'
  await flushPromises()
}

it('orders the result as question, verdict, comparison, feedback, explanation and ratings', async () => {
  await showResult('incorrect')
  const result = wrapper!.get('.smart-result')
  const classes = result.element.children
  const position = (selector: string) => Array.from(classes).indexOf(result.get(selector).element)
  const order = ['.smart-result-question', '.smart-result-verdict', '.smart-result-comparison', '.smart-result-feedback', '.smart-why', '.smart-rating-buttons'].map(position)
  expect(order).toEqual([...order].sort((a,b) => a-b))
  expect(result.get('.smart-result-verdict h2').text()).toContain(t('verdict.incorrect'))
  expect(result.get('.smart-result-answer').text()).toContain(t('smart.yourAnswer'))
  expect(result.get('.smart-result-answer').findComponent({ name: 'MathContent' }).props('text')).toBe('Meine eingereichte Antwort')
  expect(result.get('.smart-card-back').findComponent({ name: 'StudyCardBody' }).props('side')).toBe('answer')
  expect(result.get('.smart-card-back').attributes('tabindex')).toBe('-1')
  expect(result.get('.smart-result-verdict h2').attributes('tabindex')).toBe('-1')
  expect(document.activeElement).toBe(result.get('.smart-result-verdict h2').element)
  expect(result.get('details.smart-why').attributes('open')).toBeUndefined()
  expect(smart.session!.sessionStats.reviewed).toBe(0)
})

it('opens an existing explanation, and keeps it open while clearing the input', async () => {
  await showResult('correct', 'Meine Begründung')
  expect(wrapper!.get('details.smart-why').attributes('open')).toBeDefined()
  await wrapper!.get('#smart-why-input').setValue('')
  expect(wrapper!.get('details.smart-why').attributes('open')).toBeDefined()
})

it.each([['incorrect', 0], ['correct', 2]] as const)('only recommends a rating for %s without applying it', async (verdict, recommended) => {
  await showResult(verdict)
  expect(wrapper!.findComponent({ name:'StudyRatingButtons' }).props('recommendedRating')).toBe(recommended)
  expect(smart.session!.sessionStats.reviewed).toBe(0)
})

it('only rates with numeric shortcuts inside the rating group', async () => {
  await showResult('incorrect')
  const rate = vi.spyOn(smart, 'rate').mockResolvedValue()
  await wrapper!.get('#smart-why-input').trigger('keydown', { key: '2' })
  expect(rate).not.toHaveBeenCalled()
  document.body.dispatchEvent(new KeyboardEvent('keydown', { key:'3', bubbles:true }))
  await flushPromises()
  expect(rate).not.toHaveBeenCalled()
  const button = wrapper!.get('.rating-buttons button')
  ;(button.element as HTMLButtonElement).focus()
  await button.trigger('keydown', { key: '3', ctrlKey: true })
  expect(rate).not.toHaveBeenCalled()
  await button.trigger('keydown', { key: '3' })
  await flushPromises()
  expect(rate).toHaveBeenCalledWith(2)
  expect(rate).toHaveBeenCalledOnce()
})

it('focuses the completion heading after the last keyboard rating without stealing later focus', async () => {
  await smart.start()
  await mountView()
  smart.reveal()
  await flushPromises()
  const button = wrapper!.get('.rating-buttons button')
  ;(button.element as HTMLButtonElement).focus()
  await button.trigger('keydown', { key: '4' })
  await flushPromises()
  expect(smart.isDone).toBe(true)
  expect(smart.session!.sessionStats.reviewed).toBe(1)
  expect(document.activeElement).toBe(wrapper!.get('.completion-title').element)
  const next = wrapper!.get('.smart-done-actions button:last-child')
  ;(next.element as HTMLButtonElement).focus()
  await vi.advanceTimersByTimeAsync(1000)
  expect(document.activeElement).toBe(next.element)
})

it('focuses the compact question when revealing without an automatic verdict', async () => {
  await smart.start()
  await mountView()
  smart.reveal()
  await flushPromises()
  expect(document.activeElement).toBe(wrapper!.get('.smart-result-question').element)
})

it('undoes from completion and restores the original result with rating focus', async () => {
  await showResult('correct')
  await smart.rate(2); await flushPromises()
  await wrapper!.get('.study-undo-rating').trigger('click'); await flushPromises()
  expect(smart.session!.sessionStats.reviewed).toBe(0)
  expect(smart.session!.phase).toBe('reviewing')
  expect(smart.session!.typedAnswer).toBe('Meine eingereichte Antwort')
  await vi.waitFor(() => expect(document.activeElement).toBe(wrapper!.get('.rating-button').element))
  expect(wrapper!.get('.study-rating-notice').attributes('role')).toBe('status')
  expect(wrapper!.get('.study-rating-notice').text()).not.toBe('')
  await smart.rate(2)
  expect(smart.canUndoRating).toBe(true)
  wrapper!.unmount(); wrapper = undefined
  expect(smart.canUndoRating).toBe(false)
})

it('undoes during a Pomodoro break while retaining the break and focusing its heading', async () => {
  useSettingsStore().smartConfig.duration = 25
  const library = useLibraryStore()
  await library.addCard(library.decks[0]!.id, 'Second', 'Answer')
  await smart.start(); await mountView()
  smart.reveal(); await smart.rate(2)
  await vi.advanceTimersByTimeAsync(25 * 60_000); await flushPromises()
  const start = smart.session!.breakStartTime
  await wrapper!.get('.study-undo-rating').trigger('click'); await flushPromises()
  expect(smart.isBreak).toBe(true)
  expect(smart.session!.breakStartTime).toBe(start)
  await vi.waitFor(() => expect(smart.session!.sessionStats.reviewed).toBe(0))
  await vi.waitFor(() => expect(document.activeElement).toBe(wrapper!.get('.smart-break-screen h1').element))
})

it('does not move focus into another view when undo finishes after unmounting', async () => {
  await showResult('correct')
  await smart.rate(2); await flushPromises()
  let release!: () => void
  vi.spyOn(BrowserStorage.prototype, 'save').mockImplementationOnce(() => new Promise(resolve => { release = resolve }))
  await wrapper!.get('.study-undo-rating').trigger('click')
  await vi.waitFor(() => expect(release).toBeTypeOf('function'))
  wrapper!.unmount(); wrapper = undefined
  const unrelatedRating = document.createElement('button'); unrelatedRating.className = 'rating-button'
  const target = document.createElement('button')
  document.body.append(unrelatedRating, target); target.focus()
  release(); await flushPromises()
  await vi.waitFor(() => expect(smart.ratingBusy).toBe(false))
  await flushPromises()
  expect(document.activeElement).toBe(target)
  unrelatedRating.remove(); target.remove()
})
