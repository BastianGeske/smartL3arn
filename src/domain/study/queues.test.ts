import { describe, expect, it } from 'vitest'
import type { Deck, SmartConfig } from '../types'
import { buildSmartQueueFromBuckets, buildSmartStudyQueue, smartCoreCardsForDeck } from './smartQueue'
import { buildStandardQueue } from './standardQueue'
import { todayStr } from '../dates'

const deck = (id: string, dates: string[]): Deck => ({
  id,
  name: id,
  cards: dates.map((dueDate, index) => ({
    id: `${id}-${index}`,
    front: `Q${index}`,
    back: `A${index}`,
    interval: 0,
    repetitions: 0,
    easeFactor: 2.5,
    dueDate,
  })),
})

const config: SmartConfig = {
  deckIds: ['a', 'b'],
  techniques: {
    typeRecall: true,
    confidenceCheck: true,
    whyPrompt: false,
    interleaving: true,
  },
  duration: 25,
  evaluationMode: 'local',
}

const sequence = (...values: number[]) => {
  let index = 0
  return () => values[index++] ?? 0.5
}
function seededRandom(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 0x100000000
  }
}

describe('study queues', () => {
  it('also shuffles flagged extra-practice cards in a standard session', () => {
    const source = deck('focus', ['2999-01-01', '2999-01-01', '2999-01-01'])
    source.cardStats = Object.fromEntries(source.cards.map(card => [card.id, { reviews: 1, again: 1, hard: 0, smartNeedsPractice: true }]))
    const before = structuredClone(source)
    const first = buildStandardQueue(source, '2026-08-03', () => 0)
    const second = buildStandardQueue(source, '2026-08-03', () => 0.99)
    expect(first).not.toEqual(second)
    expect([...first].sort()).toEqual(source.cards.map(card => card.id).sort())
    expect([...second].sort()).toEqual([...first].sort())
    expect(source).toEqual(before)
  })
  it('preserves standard overdue, extra-practice and due/new groups while shuffling each one', () => {
    const source = deck('priorities', ['2026-08-01', '2026-08-01', '2999-01-01', '2999-01-01', '2026-08-03', ''])
    source.cardStats = Object.fromEntries(source.cards.slice(2, 4).map(card => [card.id, { reviews: 1, again: 1, hard: 0, smartNeedsPractice: true }]))
    expect(buildStandardQueue(source, '2026-08-03', () => 0)).toEqual([
      'priorities-1', 'priorities-0', 'priorities-3', 'priorities-2', 'priorities-5', 'priorities-4',
    ])
  })
  it('places overdue cards before cards due today', () => {
    const source = deck('a', ['2026-08-03', '2026-08-01'])
    const queue = buildStandardQueue(source, '2026-08-03', () => 0.5)

    expect(queue).toEqual(['a-1', 'a-0'])
  })

  it('falls back to a voluntary practice queue when nothing is due', () => {
    const source = deck('a', ['2999-08-10', '2999-08-11'])
    const result = buildSmartStudyQueue([source], config, () => 0.5)

    expect(result.mode).toBe('practice')
    expect(result.queue).toHaveLength(2)
  })

  it('interleaves selected decks', () => {
    const result = buildSmartStudyQueue(
      [deck('a', ['2026-08-03', '2026-08-03']), deck('b', ['2026-08-03', '2026-08-03'])],
      config,
      () => 0.5,
    )

    expect(result.queue.map((item) => item.deckId)).toEqual(['a', 'b', 'a', 'b'])
  })
  it('randomizes the deck order again after the first round', () => {
    const sources = ['a', 'b', 'c'].map(id => deck(id, Array(4).fill('2000-01-01')))
    const buckets = sources.map(source => ({ deckId: source.id, cards: source.cards }))
    const before = structuredClone(buckets)
    const first = buildSmartQueueFromBuckets(buckets, true, () => 0.99)
    const second = buildSmartQueueFromBuckets(buckets, true, () => 0)
    expect(first.slice(0, 3).map(item => item.deckId)).toEqual(['a', 'b', 'c'])
    expect(second.slice(0, 3)).toEqual(first.slice(0, 3))
    expect(first.slice(3).map(item => item.deckId)).not.toEqual(second.slice(3).map(item => item.deckId))
    expect(buckets).toEqual(before)
  })
  it('avoids repeating a deck at a round boundary after reshuffling', () => {
    const sources = ['a', 'b', 'c'].map(id => deck(id, Array(3).fill('2000-01-01')))
    const queue = buildSmartQueueFromBuckets(sources.map(source => ({ deckId: source.id, cards: source.cards })), true, () => 0)
    expect(queue.every((item, index) => index === 0 || item.deckId !== queue[index - 1]!.deckId)).toBe(true)
  })
  it.each([[true, '2000-01-01'], [false, '2000-01-01'], [true, '2999-01-01'], [false, '2999-01-01']] as const)('covers every eligible card exactly once across uneven mixed decks, interleaving=%s, due=%s', (interleaving, dueDate) => {
    const sources = [deck('large', Array(9).fill(dueDate)), deck('short', Array(2).fill(dueDate)), deck('single', [dueDate]), deck('empty', [])]
    sources[0]!.cardStats = { 'large-0': { reviews: 1, again: 1, hard: 0, practiceAvailableAt: Date.now() + 60000 } }
    const before = structuredClone(sources)
    const expected = sources.flatMap(source => source.cards.filter(card => card.id !== 'large-0').map(card => `${source.id}/${card.id}`)).sort()
    const orders = new Set<string>()
    for (let seed = 1; seed <= 40; seed++) {
      const { queue } = buildSmartStudyQueue(sources, { ...config, techniques: { ...config.techniques, interleaving } }, seededRandom(seed))
      expect(queue.map(item => `${item.deckId}/${item.cardId}`).sort()).toEqual(expected)
      orders.add(queue.map(item => `${item.deckId}/${item.cardId}`).join(','))
      if (interleaving) {
        for (let index = 1; index < queue.length; index++) {
          if (queue[index]!.deckId === queue[index - 1]!.deckId) {
            expect(queue.slice(index).every(item => item.deckId === queue[index]!.deckId)).toBe(true)
          }
        }
      } else {
        const blocks = queue.filter((item, index) => index === 0 || item.deckId !== queue[index - 1]!.deckId).map(item => item.deckId)
        expect(new Set(blocks).size).toBe(blocks.length)
      }
    }
    expect(orders.size).toBeGreaterThan(1)
    expect(sources).toEqual(before)
  })
  it('preserves the per-deck priority groups when the deck order changes between rounds', () => {
    const today = todayStr()
    const sources = ['a', 'b', 'c'].map(id => {
      const source = deck(id, ['2000-01-01', '2000-01-01', '2999-01-01', '2999-01-01', today, ''])
      source.cardStats = Object.fromEntries(source.cards.slice(2, 4).map(card => [card.id, { reviews: 1, again: 1, hard: 0, smartNeedsPractice: true }]))
      return source
    })
    const { queue } = buildSmartStudyQueue(sources, config, seededRandom(42))
    for (const source of sources) {
      const own = queue.filter(item => item.deckId === source.id).map(item => item.cardId)
      expect(own.slice(0, 2).sort()).toEqual([`${source.id}-0`, `${source.id}-1`])
      expect(own.slice(2, 4).sort()).toEqual([`${source.id}-2`, `${source.id}-3`])
      expect(own.slice(4).sort()).toEqual([`${source.id}-4`, `${source.id}-5`])
    }
  })
  it('keeps cards with the same ID in different decks distinct, including their purpose', () => {
    const sources = [deck('a', ['2000-01-01']), deck('b', ['2999-01-01'])]
    sources.forEach(source => { source.cards[0]!.id = 'shared' })
    sources[1]!.cardStats = { shared: { reviews: 1, again: 1, hard: 0, smartNeedsPractice: true } }
    expect(buildSmartStudyQueue(sources, config, () => 0.5).queue).toEqual([
      { deckId: 'a', cardId: 'shared', purpose: 'review' },
      { deckId: 'b', cardId: 'shared', purpose: 'relearning' },
    ])
  })

  it.each(['2026-08-01', '2026-08-03', '2999-08-03'])(
    'shuffles standard overdue, due and practice cards (%s) without changing the deck',
    (dueDate) => {
      const source = deck('a', [dueDate, dueDate, dueDate])
      const before = structuredClone(source)
      const first = buildStandardQueue(source, '2026-08-03', () => 0)
      const second = buildStandardQueue(source, '2026-08-03', () => 0.99)
      expect(first).not.toEqual(second)
      expect([...first].sort()).toEqual(['a-0', 'a-1', 'a-2'])
      expect([...second].sort()).toEqual([...first].sort())
      expect(source).toEqual(before)
    },
  )

  it.each(['2000-01-01', '2999-01-01'])(
    'varies smart card order even with different weakness scores in core/practice (%s)',
    (dueDate) => {
      const source = deck('a', [dueDate, dueDate, dueDate])
      source.cards.forEach((card, index) => { card.difficulty = index * 4 + 1 })
      source.cardStats = { 'a-2': { reviews: 10, again: 8, hard: 2 } }
      const before = structuredClone(source)
      const first = buildSmartStudyQueue([source], config, sequence(0.01, 0.5, 0.99))
      const second = buildSmartStudyQueue([source], config, sequence(0.99, 0.5, 0.01))
      expect(first.queue.map((item) => item.cardId)).toEqual(['a-0', 'a-1', 'a-2'])
      expect(second.queue.map((item) => item.cardId)).toEqual(['a-2', 'a-1', 'a-0'])
      expect(source).toEqual(before)
    },
  )

  it('keeps smart overdue, extra practice and due/new priorities when shuffling', () => {
    const source = deck('a', ['2026-08-03', '2999-08-03', '2026-08-01', '2999-08-04', ''])
    source.cardStats = { 'a-1': { reviews: 1, again: 1, hard: 0, smartNeedsPractice: true } }
    const cards = smartCoreCardsForDeck(source, '2026-08-03', sequence(0.01, 0.99, 0.5, 0.1))
    expect(cards.map((card) => card.id)).toEqual(['a-2', 'a-1', 'a-4', 'a-0'])
  })

  it.each([true, false])('varies the starting deck while preserving interleaving=%s', (interleaving) => {
    const sources = [deck('a', ['2000-01-01', '2000-01-01']), deck('b', ['2000-01-01'])]
    const before = structuredClone(sources)
    const settings = { ...config, techniques: { ...config.techniques, interleaving } }
    const first = buildSmartStudyQueue(sources, settings, sequence(0.1, 0.2, 0.3, 0.99))
    const second = buildSmartStudyQueue(sources, settings, sequence(0.1, 0.2, 0.3, 0))
    expect(first.queue.map((item) => item.deckId)).toEqual(interleaving ? ['a', 'b', 'a'] : ['a', 'a', 'b'])
    expect(second.queue.map((item) => item.deckId)).toEqual(['b', 'a', 'a'])
    expect(second.queue.map((item) => item.cardId).sort()).toEqual(['a-0', 'a-1', 'b-0'])
    expect(sources).toEqual(before)
  })
})
