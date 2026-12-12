import { practiceReady, studyPurpose } from './practice'
import { isDue, todayStr } from '../dates'
import type { Card, Deck, SmartConfig, SmartQueueItem } from '../types'
import { shuffleInPlace, shuffleStudyCards } from './standardQueue'

export function isSmartNeedsPracticeCard(deck: Deck, cardId: string): boolean {
  return deck.cardStats?.[cardId]?.smartNeedsPractice === true
}

export function smartCoreCardsForDeck(
  deck: Deck,
  today = todayStr(),
  random = Math.random,
): Card[] {
  const cards = deck.cards.filter(card => practiceReady(deck, card.id)
    && (isDue(card, today) || isSmartNeedsPracticeCard(deck, card.id)))
  return shuffleStudyCards(deck, cards, random)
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
        cards: shuffleStudyCards(deck, deck.cards.filter(card => practiceReady(deck, card.id)), random),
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
