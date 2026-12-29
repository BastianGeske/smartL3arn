import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, disposePinia, setActivePinia } from 'pinia'
import { useStudyStore } from './study'
import { useSmartStudyStore } from './smartStudy'
import { useLibraryStore } from './library'
import { useSettingsStore } from './settings'
import { useUiStore } from './ui'
import { createCard } from '../domain/importExport'
import { BrowserStorage } from '../services/storage/browserStorage'
import type { Rating, StudySession } from '../domain/types'

const bridge = vi.hoisted(() => ({ evaluateAnswer: vi.fn() }))
vi.mock('../services/ai', () => ({ getAiBridge: () => bridge }))
vi.mock('../services/native', () => ({ syncStatusBar: async () => undefined }))
let pinia: ReturnType<typeof createPinia>
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
  vi.setSystemTime(new Date('2026-11-10T12:00:00'))
  localStorage.clear()
  pinia = createPinia(); setActivePinia(pinia)
  const library = useLibraryStore()
  const deck = await library.createDeck('Undo')
  await library.addCard(deck.id, 'Question', 'Answer')
  const settings = useSettingsStore()
  settings.smartConfig.deckIds = [deck.id]
  settings.smartConfig.duration = 0
  settings.smartConfig.evaluationMode = 'local'
})
afterEach(() => { disposePinia(pinia); vi.restoreAllMocks(); vi.useRealTimers() })
const modes = ['standard', 'smart'] as const
type Mode = typeof modes[number]
async function begin(mode: Mode) {
  if (mode === 'smart') { const store = useSmartStudyStore(); expect(await store.start()).toBe(true); return store }
  const store = useStudyStore(); expect(store.start(useLibraryStore().decks[0]!.id)).toBe(true); return store
}
async function rate(mode: Mode, rating: Rating) {
  if (mode === 'smart') { const store = useSmartStudyStore(); store.reveal(); await store.rate(rating) }
  else { const store = useStudyStore(); store.flip(); await store.rate(rating) }
}
const stats = (mode: Mode) => mode === 'smart' ? useSmartStudyStore().session!.sessionStats : useStudyStore().sessionStats
const done = (mode: Mode) => mode === 'smart' ? useSmartStudyStore().isDone : useStudyStore().complete

describe.each(modes)('%s rating undo', mode => {
  it.each([0, 1, 2, 3] as const)('restores scheduling, statistics, retries and completion after rating %s', async rating => {
    const store = await begin(mode)
    const library = useLibraryStore()
    const before = JSON.parse(JSON.stringify(library.data))
    const originalCard = store.currentCard
    await rate(mode, rating)
    expect(store.canUndoRating).toBe(true)
    expect(stats(mode).reviewed).toBe(1)
    expect(await store.undoRating()).toBe(true)
    expect(library.data).toEqual(before)
    expect(stats(mode).reviewed).toBe(0)
    expect(store.ratingUndone).toBe(true)
    expect(useUiStore().notifications.some(message => message.key === 'study.ratingUndone')).toBe(false)
    expect(done(mode)).toBe(false)
    expect(store.currentCard).toEqual(originalCard)
    if (mode === 'smart') expect(useSmartStudyStore().session).toMatchObject({ index: 0, phase: 'reviewing', requeues: {} })
    else expect(useStudyStore()).toMatchObject({ index: 0, phase: 'main', flipped: true, learningQueue: [] })
    expect(store.canUndoRating).toBe(false)
    expect(await store.undoRating()).toBe(false)
    await store.rate(3)
    expect(stats(mode)).toMatchObject({ reviewed: 1, easy: 1 })
  })

  it('restores a full 90-entry history including the evicted oldest entry', async () => {
    const deck = useLibraryStore().decks[0]!
    const history: StudySession[] = Array.from({ length: 90 }, (_, i) => ({ date: `2026-01-${String(i % 28 + 1).padStart(2, '0')}`, reviewed: i + 1, again: 0, hard: 0, good: i + 1, easy: 0 }))
    deck.sessions = history
    const store = await begin(mode)
    await rate(mode, 2)
    expect(deck.sessions).toHaveLength(90)
    expect(deck.sessions[0]).not.toEqual(history[0])
    await store.undoRating()
    expect(deck.sessions).toEqual(history)
  })

  it('keeps only the latest rating available and preserves earlier progress', async () => {
    const library = useLibraryStore()
    const deck = library.decks[0]!
    await library.addCard(deck.id, 'Second', 'Answer')
    await library.addCard(deck.id, 'Third', 'Answer')
    const store = await begin(mode)
    await rate(mode, 2)
    const afterFirst = JSON.parse(JSON.stringify(library.data))
    const second = store.currentCard!.id
    await rate(mode, 3)
    await store.undoRating()
    expect(library.data).toEqual(afterFirst)
    expect(stats(mode)).toMatchObject({ reviewed: 1, good: 1, easy: 0 })
    expect(store.currentCard!.id).toBe(second)
    expect(await store.undoRating()).toBe(false)
  })

  it('does not undo unrelated card edits and rejects edits to the rated card', async () => {
    const deck = useLibraryStore().decks[0]!
    deck.cards.push(createCard('Other', 'Answer'))
    const store = await begin(mode)
    const ratedId = store.currentCard!.id
    await rate(mode, 2)
    const other = deck.cards.find(card => card.id !== ratedId)!
    other.front = 'Independent edit'
    expect(await store.undoRating()).toBe(true)
    expect(other.front).toBe('Independent edit')
    await store.rate(2)
    deck.cards.find(card => card.id === ratedId)!.front = 'Changed rated card'
    const before = JSON.parse(JSON.stringify(deck))
    expect(store.canUndoRating).toBe(false)
    expect(await store.undoRating()).toBe(false)
    expect(deck).toEqual(before)
  })

  it('restores the same generated question and solution', async () => {
    const card = useLibraryStore().decks[0]!.cards[0]!
    card.front = '{a}+1'
    card.task = { kind: 'calculation', answer: { kind: 'number', value: '0' }, generation: { parameters: { a: { min: 1, max: 100000 } }, answer: { kind: 'number', expression: 'a+1' } } }
    const store = await begin(mode)
    const generated = JSON.parse(JSON.stringify(store.currentCard))
    await rate(mode, 2)
    await store.undoRating()
    expect(store.currentCard).toEqual(generated)
  })

  it('retains undo after a rating write failure and persists the corrected state', async () => {
    const store = await begin(mode)
    const before = JSON.parse(JSON.stringify(useLibraryStore().decks[0]!.cards[0]))
    vi.spyOn(BrowserStorage.prototype, 'save').mockRejectedValueOnce(new Error('Disk full'))
    await rate(mode, 2)
    expect(store.canUndoRating).toBe(true)
    expect(useLibraryStore().persistenceIssue).toBe('save')
    expect(await store.undoRating()).toBe(true)
    expect(useLibraryStore().persistenceIssue).toBe(null)
    expect((await new BrowserStorage().load()).decks[0]!.cards[0]).toEqual(before)
  })

  it('keeps an applied undo in memory if its write fails and allows a later save', async () => {
    const store = await begin(mode)
    await rate(mode, 2)
    vi.spyOn(BrowserStorage.prototype, 'save').mockRejectedValueOnce(new Error('Disk full'))
    expect(await store.undoRating()).toBe(true)
    expect(stats(mode).reviewed).toBe(0)
    expect(store.canUndoRating).toBe(false)
    expect(useLibraryStore().persistenceIssue).toBe('save')
    await useLibraryStore().persist()
    expect((await new BrowserStorage().load()).decks[0]!.sessions || []).toEqual([])
  })

  it('blocks duplicate ratings and undo while a rating write is pending', async () => {
    const store = await begin(mode)
    let release!: () => void
    const save = vi.spyOn(BrowserStorage.prototype, 'save').mockImplementationOnce(() => new Promise(resolve => { release = resolve }))
    const pending = rate(mode, 2)
    await vi.waitFor(() => expect(release).toBeTypeOf('function'))
    expect(store.ratingBusy).toBe(true)
    expect(await store.undoRating()).toBe(false)
    await store.rate(3)
    expect(stats(mode).reviewed).toBe(1)
    release(); await pending
    expect(store.ratingBusy).toBe(false)
    expect(save).toHaveBeenCalledTimes(1)
    expect(await store.undoRating()).toBe(true)
  })

  it('clears undo when leaving or starting another session', async () => {
    const store = await begin(mode)
    await rate(mode, 2)
    store.clearUndoRating()
    expect(store.canUndoRating).toBe(false)
    await store.end()
    expect(await store.undoRating()).toBe(false)
  })
})

it('Smart undo restores the submitted answer, working, feedback and elaboration', async () => {
  const smart = await begin('smart') as ReturnType<typeof useSmartStudyStore>
  smart.session!.typedAnswer = 'Original answer'
  smart.session!.response = { kind: 'text', value: 'Original answer' }
  smart.session!.confidenceLevel = 'high'
  smart.session!.elaboration = 'Original explanation'
  smart.reveal()
  smart.session!.evaluation = { source: 'openrouter', verdict: 'correct', feedback: 'Original feedback' }
  const before = JSON.parse(JSON.stringify(smart.session))
  await smart.rate(2)
  await smart.undoRating()
  expect(JSON.parse(JSON.stringify(smart.session))).toEqual(before)
})

it('Smart undo invalidates a pending AI evaluation on the following card', async () => {
  const deck = useLibraryStore().decks[0]!
  deck.cards.push(createCard('Second', 'Answer'))
  const smart = await begin('smart') as ReturnType<typeof useSmartStudyStore>
  const first = smart.currentCard!.id
  await rate('smart', 2)
  useSettingsStore().smartConfig.evaluationMode = 'openrouter'
  let resolve!: (value: unknown) => void
  bridge.evaluateAnswer.mockReturnValueOnce(new Promise(done => { resolve = done }))
  smart.session!.typedAnswer = 'Next answer'
  const pending = smart.checkAnswer()
  expect(smart.session!.isEvaluating).toBe(true)
  await smart.undoRating()
  resolve({ ok: true, result: { verdict: 'incorrect', feedback: 'Late feedback' } })
  await pending
  expect(smart.currentCard!.id).toBe(first)
  expect(smart.session).toMatchObject({ phase: 'reviewing', isEvaluating: false, evaluation: null })
})

it('Smart undo restores all affected deck histories after mixed-deck completion', async () => {
  const library = useLibraryStore()
  const other = await library.createDeck('Other')
  await library.addCard(other.id, 'Other question', 'Answer')
  useSettingsStore().smartConfig.deckIds.push(other.id)
  const smart = await begin('smart') as ReturnType<typeof useSmartStudyStore>
  await rate('smart', 2)
  const firstDeck = library.decks.find(deck => deck.id !== smart.currentDeck!.id)!
  await rate('smart', 3)
  expect(library.decks.every(deck => deck.sessions?.length === 1)).toBe(true)
  await smart.undoRating()
  expect(library.decks.every(deck => !deck.sessions?.length)).toBe(true)
  expect(smart.session!.perDeck.get(firstDeck.id)?.reviewed).toBe(1)
  expect(smart.session!.sessionStats.reviewed).toBe(1)
})

it.each([10, 25])('Smart undo after a %s-minute limit corrects history without reopening or resetting clocks', async duration => {
  const settings = useSettingsStore(); settings.smartConfig.duration = duration
  const deck = useLibraryStore().decks[0]!
  deck.cards.push(createCard('Second', 'Answer'))
  const smart = await begin('smart') as ReturnType<typeof useSmartStudyStore>
  await rate('smart', 2)
  await vi.advanceTimersByTimeAsync(duration * 60_000)
  expect(smart.session!.timeUp).toBe(true)
  const breakStart = smart.session!.breakStartTime
  const start = smart.session!.startTime
  expect(deck.sessions).toHaveLength(1)
  await smart.undoRating()
  expect(smart.session!.sessionStats.reviewed).toBe(0)
  expect(deck.sessions || []).toEqual([])
  expect(smart.session!.timeUp).toBe(true)
  expect(smart.session!.startTime).toBe(start)
  expect(smart.session!.breakStartTime).toBe(breakStart)
  expect(smart.isBreak).toBe(duration === 25)
  expect(smart.isDone).toBe(duration === 10)
})

it('Smart undo after expiry preserves earlier ratings and replaces the saved session totals', async () => {
  const settings = useSettingsStore(); settings.smartConfig.duration = 10
  const deck = useLibraryStore().decks[0]!
  deck.cards.push(createCard('Second', 'Answer'), createCard('Third', 'Answer'))
  const smart = await begin('smart') as ReturnType<typeof useSmartStudyStore>
  await rate('smart', 2); await rate('smart', 3)
  await vi.advanceTimersByTimeAsync(10 * 60_000)
  await smart.undoRating()
  expect(smart.isDone).toBe(true)
  expect(deck.sessions).toMatchObject([{ reviewed: 1, good: 1, easy: 0 }])
})

it.each([false, true])('Smart undo at natural completion keeps the original deadline (expired=%s)', async expired => {
  useSettingsStore().smartConfig.duration = 25
  const smart = await begin('smart') as ReturnType<typeof useSmartStudyStore>
  const start = smart.session!.startTime
  await rate('smart', 2)
  await vi.advanceTimersByTimeAsync(expired ? 26 * 60_000 : 60_000)
  await smart.undoRating()
  expect(smart.session!.startTime).toBe(start)
  expect(smart.isDone).toBe(expired)
  expect(smart.isBreak).toBe(false)
  if (!expired) {
    expect(smart.remainingMs).toBe(24 * 60_000)
    await vi.advanceTimersByTimeAsync(24 * 60_000)
    expect(smart.isBreak).toBe(true)
  }
})

it('Smart undo at the deadline handles expiry even before the next timer tick', async () => {
  useSettingsStore().smartConfig.duration = 25
  const deck = useLibraryStore().decks[0]!
  deck.cards.push(createCard('Second', 'Answer'))
  const smart = await begin('smart') as ReturnType<typeof useSmartStudyStore>
  await rate('smart', 2)
  vi.setSystemTime(new Date(smart.session!.startTime + 25 * 60_000))
  await smart.undoRating()
  await smart.saveSessions()
  expect(smart.isBreak).toBe(true)
  expect(smart.session!.sessionStats.reviewed).toBe(0)
  expect(deck.sessions || []).toEqual([])
})

it.each(modes)('%s invalidates undo immediately when an exit is queued behind a write', async mode => {
  const deck = useLibraryStore().decks[0]!
  deck.cards.push(createCard('Second', 'Answer'), createCard('Third', 'Answer'))
  const store = await begin(mode)
  await rate(mode, 2); await rate(mode, 3)
  let release!: () => void
  vi.spyOn(BrowserStorage.prototype, 'save').mockImplementationOnce(() => new Promise(resolve => { release = resolve }))
  const pending = useLibraryStore().persist()
  await vi.waitFor(() => expect(release).toBeTypeOf('function'))
  const leaving = store.end()
  expect(store.canUndoRating).toBe(false)
  expect(await store.undoRating()).toBe(false)
  release(); await Promise.all([pending, leaving])
  expect(deck.sessions).toMatchObject([{ reviewed: 2, good: 1, easy: 1 }])
})

it('standard undo preserves prototype-like card IDs in retry counters', async () => {
  const deck = useLibraryStore().decks[0]!
  deck.cards[0]!.id = 'toString'
  deck.cards.push(createCard('Second', 'Answer'))
  vi.spyOn(Math, 'random').mockReturnValue(0.999)
  const study = await begin('standard') as ReturnType<typeof useStudyStore>
  expect(study.currentCard!.id).toBe('toString')
  await rate('standard', 2)
  await study.undoRating()
  await study.rate(0)
  expect(study.learningQueue).toContain('toString')
})
