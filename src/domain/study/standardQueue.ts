import { practiceReady } from './practice'
import { isDue, todayStr } from '../dates'
import type { Card, Deck } from '../types'

export function shuffleInPlace<T>(items: T[], random = Math.random): T[] {
  for (let index = items.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1))
    ;[items[index], items[other]] = [items[other], items[index]]
  }
  return items
}

export function shuffleStudyCards(deck: Deck, cards: Card[], random = Math.random): Card[] {
  // Weighted sampling without replacement mixes reviews with less-practised cards.
  return cards
    .map(card => ({
      card,
      priority: -Math.log1p(-random()) * (1 + (deck.cardStats?.[card.id]?.reviews || 0)),
    }))
    .sort((left, right) => left.priority - right.priority)
    .map(item => item.card)
}

export function buildStandardQueue(
  deck: Deck,
  today = todayStr(),
  random = Math.random,
): string[] {
  const cards = deck.cards.filter(card => practiceReady(deck, card.id))
  const core = cards.filter(card => isDue(card, today) || deck.cardStats?.[card.id]?.smartNeedsPractice)
  return shuffleStudyCards(deck, core.length ? core : cards, random).map(card => card.id)
}
