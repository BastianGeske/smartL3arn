import { useGeneratedCard } from '../composables/useGeneratedCard'
import { useStudyAvailability } from '../composables/useStudyAvailability'
import { advanceReady, practiceReady, recordPractice, retryLimit, studyPurpose } from '../domain/study/practice'
import type { Card, CardStats, Deck, StudyPurpose, StudySession } from '../domain/types'
import { computed, ref, shallowRef, triggerRef, watch } from 'vue'
import { defineStore } from 'pinia'
import { buildStandardQueue } from '../domain/study/standardQueue'
import { scheduleCard } from '../domain/scheduling/fsrs'
import {
  emptySessionStats,
  ratingKey,
  type Rating,
  type SessionStats,
} from '../domain/types'
import { todayStr } from '../domain/dates'
import { useLibraryStore } from './library'
import { useUiStore } from './ui'

interface StandardSession {
  deckId: string | null
  stats: SessionStats
  practice: boolean
  saved: boolean
}

interface RatingUndo {
  session: StandardSession
  deck: Deck
  card: Card
  renderedCard: Card
  cardStats?: CardStats
  hadStats: boolean
  history?: StudySession[]
  expectedCard: string
  expectedStats?: string
  expectedHistory?: string
  mainQueue: string[]
  learningQueue: string[]
  phase: 'main' | 'learning'
  index: number
  retries: Record<string, number>
  stats: SessionStats
}

export const useStudyStore = defineStore('study', () => {
  const library = useLibraryStore()
  const ui = useUiStore()
  const session = ref<StandardSession>({ deckId: null, stats: emptySessionStats(), practice: false, saved: false })
  const deckId = computed(() => session.value.deckId)
  const mainQueue = ref<string[]>([])
  const learningQueue = ref<string[]>([])
  const phase = ref<'main' | 'learning'>('main')
  const index = ref(0)
  const flipped = ref(false)
  const attemptSequence = ref(0)
  const purposes = ref<Record<string, StudyPurpose>>({})
  const retries = ref<Record<string, number>>(Object.create(null))
  const currentPurpose = computed(() => phase.value === 'learning' && purposes.value[currentCard.value?.id || ''] !== 'practice' ? 'relearning' : purposes.value[currentCard.value?.id || ''])
  const sessionStats = computed(() => session.value.stats)
  const ratingBusy = ref(false)
  const ratingUndone = ref(false)
  let ratingWaiting = false
  const undo = shallowRef<RatingUndo>()
  let undoEpoch = 0

  const deck = computed(() => deckId.value ? library.deckById(deckId.value) : undefined)
  const currentQueue = computed(() => (
    phase.value === 'main' ? mainQueue.value : learningQueue.value
  ))
  const sourceCard = computed(() => (
    deck.value?.cards.find((card) => card.id === currentQueue.value[index.value])
  ))
  const { currentCard, generationError, restoreGeneratedCard } = useGeneratedCard(sourceCard, () => [attemptSequence.value, phase.value, index.value])
  watch(() => JSON.stringify([sourceCard.value?.front, sourceCard.value?.back, sourceCard.value?.task]), () => { flipped.value = false }, { flush: 'sync' })
  const complete = computed(() => (
    phase.value === 'main'
      ? index.value >= mainQueue.value.length && learningQueue.value.length === 0
      : index.value >= learningQueue.value.length
  ))

  const { availability, refreshAvailability } = useStudyAvailability(() => deck.value ? [deck.value] : [])

  function validUndo(snapshot: RatingUndo): boolean {
    const target = library.deckById(snapshot.deck.id)
    if (target !== snapshot.deck) return false
    const ids = new Set(target.cards.map(card => card.id))
    return session.value === snapshot.session && target === snapshot.deck
      && JSON.stringify(target.cards.find(card => card.id === snapshot.card.id)) === snapshot.expectedCard
      && JSON.stringify(target.cardStats?.[snapshot.card.id]) === snapshot.expectedStats
      && JSON.stringify(target.sessions) === snapshot.expectedHistory
      && [...snapshot.mainQueue, ...snapshot.learningQueue].every(id => ids.has(id))
  }
  const canUndoRating = computed(() => Boolean(undo.value && validUndo(undo.value)
    && !library.transactionBusy && !['load', 'conflict'].includes(library.persistenceIssue || '')))

  function clearUndoRating(): void { undoEpoch++; undo.value = undefined; ratingUndone.value = false }

  async function undoRating(): Promise<boolean> {
    const snapshot = undo.value
    if (!snapshot || ratingBusy.value) return false
    let applied = false
    ratingBusy.value = true
    ratingWaiting = true
    try {
      await library.persist(() => {
        ratingWaiting = false
        if (undo.value !== snapshot) return false
        if (!validUndo(snapshot)) {
          clearUndoRating()
          ui.showError('study.undoUnavailable')
          return false
        }
        const target = snapshot.deck
        target.cards[target.cards.findIndex(card => card.id === snapshot.card.id)] = snapshot.card
        if (snapshot.cardStats) {
          target.cardStats ||= Object.create(null) as Record<string, CardStats>
          Object.defineProperty(target.cardStats, snapshot.card.id, { value: snapshot.cardStats, enumerable: true, writable: true, configurable: true })
        } else {
          delete target.cardStats?.[snapshot.card.id]
          if (!snapshot.hadStats && !Object.keys(target.cardStats || {}).length) delete target.cardStats
        }
        if (snapshot.history) target.sessions = snapshot.history
        else delete target.sessions
        mainQueue.value = snapshot.mainQueue
        learningQueue.value = snapshot.learningQueue
        retries.value = snapshot.retries
        phase.value = snapshot.phase
        index.value = snapshot.index
        session.value.stats = snapshot.stats
        session.value.saved = false
        restoreGeneratedCard(snapshot.renderedCard)
        flipped.value = true
        clearUndoRating()
        ratingUndone.value = true
        applied = true
        return true
      })
    } catch { /* The library notice reports write failures. */ }
    finally { ratingBusy.value = false; ratingWaiting = false }
    if (applied) refreshAvailability()
    return applied
  }

  function start(nextDeckId: string): boolean {
    if (library.transactionBusy || ratingWaiting || library.persistenceIssue === 'conflict' || library.persistenceIssue === 'load') return false
    const nextDeck = library.deckById(nextDeckId)
    if (!nextDeck?.cards.length) return false
    const queue = buildStandardQueue(nextDeck)
    if (!queue.length) return false
    void saveSessions()
    clearUndoRating()
    attemptSequence.value++
    mainQueue.value = queue
    purposes.value = Object.fromEntries(nextDeck.cards.map(card => [card.id, studyPurpose(nextDeck, card)]))
    retries.value = Object.create(null)
    session.value = {
      deckId: nextDeckId,
      stats: emptySessionStats(),
      practice: queue.every(id => purposes.value[id] === 'practice'),
      saved: false,
    }
    learningQueue.value = []
    phase.value = 'main'
    index.value = 0
    flipped.value = false
    return true
  }

  function flip(): void {
    if (generationError.value) return
    flipped.value = !flipped.value
  }

  async function rate(rating: Rating): Promise<void> {
    const cardId = currentCard.value?.id
    if (generationError.value || !cardId || !deck.value || !flipped.value || session.value.saved || ratingBusy.value
      || !practiceReady(deck.value, cardId)) return
    const value = session.value
    const epoch = undoEpoch
    ratingBusy.value = true
    ratingWaiting = true
    try { await library.persist(() => {
      ratingWaiting = false
      const currentDeck = deck.value
      const card = sourceCard.value
      if (session.value !== value || !currentDeck || !card || card.id !== cardId || session.value.saved || !flipped.value
        || !practiceReady(currentDeck, cardId)) return false

      const snapshot: RatingUndo = {
        session: value, deck: currentDeck,
        ...JSON.parse(JSON.stringify({ card, renderedCard: currentCard.value, cardStats: currentDeck.cardStats?.[card.id],
          history: currentDeck.sessions, stats: sessionStats.value })),
        hadStats: Boolean(currentDeck.cardStats),
        mainQueue: [...mainQueue.value], learningQueue: [...learningQueue.value],
        phase: phase.value, index: index.value, retries: Object.assign(Object.create(null), retries.value),
        expectedCard: '', expectedHistory: JSON.stringify(currentDeck.sessions),
      }
      undo.value = epoch === undoEpoch ? snapshot : undefined
      ratingUndone.value = false

      const key = ratingKey(rating)
      sessionStats.value.reviewed += 1
      sessionStats.value[key] += 1
      const cardIndex = currentDeck.cards.findIndex((item) => item.id === card.id)
      if (currentPurpose.value !== 'practice') currentDeck.cards[cardIndex] = scheduleCard(card, rating)

      recordPractice(currentDeck, card, rating, currentPurpose.value || 'review')
      const count = retries.value[card.id] || 0
      if (count < retryLimit(rating)) {
        retries.value[card.id] = count + 1
        learningQueue.value.push(card.id)
      }
      index.value += 1

      if (
        phase.value === 'main'
        && index.value >= mainQueue.value.length
        && learningQueue.value.length > 0
      ) {
        phase.value = 'learning'
        index.value = 0
      }

      advanceReady(currentQueue.value, index.value, id => practiceReady(currentDeck, id))

      flipped.value = false
      if (complete.value) appendSession(session.value)
      snapshot.expectedCard = JSON.stringify(currentDeck.cards[cardIndex])
      snapshot.expectedStats = JSON.stringify(currentDeck.cardStats?.[card.id])
      undo.value = epoch === undoEpoch ? snapshot : undefined
      triggerRef(undo)
      return true
    }) } catch { /* The library notice reports write failures. */ }
    finally { ratingBusy.value = false; ratingWaiting = false }
  }

  function skipGenerationError() {
    if (!generationError.value) return
    index.value++
    if (phase.value === 'main' && index.value >= mainQueue.value.length && learningQueue.value.length) { phase.value = 'learning'; index.value = 0 }
    const currentDeck = deck.value
    if (currentDeck) advanceReady(currentQueue.value, index.value, id => practiceReady(currentDeck, id))
    flipped.value = false
  }

  function appendSession(value: StandardSession): boolean {
    if (!value.deckId || value.saved || !value.stats.reviewed) return false
    const target = library.deckById(value.deckId)
    if (!target) return false
    const entry = { date: todayStr(), ...value.stats, practice: value.practice }
    const snapshot = undo.value
    if (snapshot?.session === value && snapshot.expectedHistory !== JSON.stringify(target.sessions)) clearUndoRating()
    target.sessions = [...(target.sessions || []), entry].slice(-90)
    if (undo.value?.session === value) undo.value.expectedHistory = JSON.stringify(target.sessions)
    triggerRef(undo)
    value.saved = true
    return true
  }

  async function saveSessions(closing = false): Promise<void> {
    // Capture this session even if start() replaces it while the write is queued.
    const value = session.value
    if (!closing && !ratingWaiting && (!value.stats.reviewed || (value.saved && library.persistenceIssue !== 'save'))) return
    await library.persist(() => {
      const changed = appendSession(value) || (value.saved && library.persistenceIssue === 'save')
      if (closing) value.saved = true
      return changed
    }).catch(() => undefined)
  }

  async function end(): Promise<void> {
    const value = session.value
    clearUndoRating()
    await saveSessions(true)
    if (session.value === value) value.deckId = null
  }

  return {
    deckId,
    mainQueue,
    learningQueue,
    phase,
    index,
    flipped,
    currentPurpose,
    availability,
    refreshAvailability,
    end,
    sessionStats,
    deck,
    currentCard, generationError, skipGenerationError,
    complete,
    start,
    saveSessions,
    flip,
    rate,
    canUndoRating, undoRating, clearUndoRating, ratingBusy, ratingUndone,
  }
})
