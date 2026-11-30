import { practiceReady, studyPurpose } from './practice'
import { isDue, todayStr } from '../dates'
import type { Card, Deck, SmartConfig, SmartQueueItem } from '../types'
import { shuffleInPlace } from './standardQueue'

export function isSmartNeedsPracticeCard(deck: Deck, cardId: string): boolean {
  return deck.cardStats?.[cardId]?.smartNeedsPractice === true
}

function smartWeaknessScore(deck: Deck, card: Card): number {
  const stats = deck.cardStats?.[card.id]
  const reviews = stats?.reviews || 0
  const againRate = reviews ? (stats?.again || 0) / reviews : 0
  const hardRate = reviews ? (stats?.hard || 0) / reviews : 0
  const difficulty = (card.difficulty || 5) / 10
  const focusBonus = isSmartNeedsPracticeCard(deck, card.id) ? 2 : 0
  return focusBonus + againRate + hardRate * 0.5 + difficulty * 0.25
}

function shuffleSmartCards(deck: Deck, cards: Card[], random = Math.random): Card[] {
  // Weighted sampling without replacement: weaker cards tend to appear earlier,
  // but different scores never force the same order in every session.
  return cards
    .map((card) => ({
      card,
      priority: -Math.log1p(-random()) / (1 + smartWeaknessScore(deck, card)),
    }))
    .sort((left, right) => left.priority - right.priority)
    .map((item) => item.card)
}

export function smartCoreCardsForDeck(
  deck: Deck,
  today = todayStr(),
  random = Math.random,
): Card[] {
  const overdue: Card[] = []
  const focus: Card[] = []
  const dueToday: Card[] = []

  deck.cards.forEach((card) => {
    if (!practiceReady(deck, card.id)) return
    const due = isDue(card, today)
    if (due && card.dueDate && card.dueDate < today) overdue.push(card)
    else if (due) dueToday.push(card)
    else if (isSmartNeedsPracticeCard(deck, card.id)) focus.push(card)
  })

  return [
    ...shuffleSmartCards(deck, overdue, random),
    ...shuffleSmartCards(deck, focus, random),
    ...shuffleSmartCards(deck, dueToday, random),
  ]
}

interface SmartBucket {
  deckId: string
  cards: Card[]
}

export function buildSmartQueueFromBuckets(
  sourceBuckets: SmartBucket[],
  interleaving: boolean,
  random = Math.random,
): SmartQueueItem[] {
  const buckets = sourceBuckets.map((bucket) => ({ ...bucket, cards: [...bucket.cards] }))
  if (!interleaving) {
    return buckets.flatMap((bucket) => bucket.cards.map((card) => ({
      deckId: bucket.deckId,
      cardId: card.id,
    })))
  }

  const queue: SmartQueueItem[] = []
  let round = buckets.filter(bucket => bucket.cards.length)
  while (round.length) {
    // The caller randomizes the first round. Re-mix subsequent rounds rather
    // than repeating a predictable A–B–C pattern for the entire session.
    if (queue.length) {
      shuffleInPlace(round, random)
      const previousDeck = queue[queue.length - 1]!.deckId
      if (round.length > 1 && round[0]!.deckId === previousDeck) {
        const other = 1 + Math.floor(random() * (round.length - 1))
        ;[round[0], round[other]] = [round[other]!, round[0]!]
      }
    }
    round.forEach((bucket) => {
      const card = bucket.cards.shift()!
      queue.push({ deckId: bucket.deckId, cardId: card.id })
    })
    round = round.filter(bucket => bucket.cards.length)
  }
  return queue
}

export function buildSmartStudyQueue(
  selectedDecks: Deck[],
  config: SmartConfig,
  random = Math.random,
): { queue: SmartQueueItem[]; mode: 'core' | 'practice'; hasCore: boolean } {
  const coreBuckets = selectedDecks
    .map((deck) => ({
      deckId: deck.id,
      cards: smartCoreCardsForDeck(deck, todayStr(), random),
    }))
    .filter((bucket) => bucket.cards.length > 0)

  const hasCore = coreBuckets.length > 0
  const buckets = hasCore
    ? coreBuckets
    : selectedDecks
      .map((deck) => ({
        deckId: deck.id,
        cards: shuffleSmartCards(deck, deck.cards.filter(card => practiceReady(deck, card.id)), random),
      }))
      .filter((bucket) => bucket.cards.length > 0)

  const purposes = new Map(selectedDecks.map(deck => [deck.id, new Map(deck.cards.map(card => [card.id, studyPurpose(deck, card)]))]))
  return {
    queue: buildSmartQueueFromBuckets(shuffleInPlace(buckets, random), config.techniques.interleaving, random).map(item => {
      return { ...item, purpose: purposes.get(item.deckId)!.get(item.cardId)! }
    }),
    mode: hasCore ? 'core' : 'practice',
    hasCore,
  }
}
