import { computed, shallowRef, watch, type Ref } from 'vue'
import { generateTask } from '../../shared/generation.mjs'
import { taskSolution } from '../../shared/tasks.mjs'
import type { Card } from '../domain/types'

export function useGeneratedCard(source: Ref<Card | undefined>, attempt: () => unknown) {
  const instance = shallowRef<Card>()
  const generationError = shallowRef(false)
  watch(() => JSON.stringify([attempt(), source.value?.id, source.value?.front, source.value?.back, source.value?.task]), () => {
    const card = source.value
    generationError.value = false
    if (card?.task?.kind !== 'calculation' || !card.task.generation) { instance.value = card; return }
    try {
      const seed = crypto.getRandomValues(new Uint32Array(1))[0]!
      const result = generateTask(card.task, card.front, seed)
      instance.value = { ...card, front: result.front, task: result.task, back: taskSolution(result.task, result.front)! }
    } catch { generationError.value = true; instance.value = card }
  }, { immediate: true, flush: 'sync' })
  function restoreGeneratedCard(card: Card): void {
    instance.value = card
    generationError.value = false
  }
  return { currentCard: computed(() => source.value?.task?.kind === 'calculation' && source.value.task.generation ? instance.value : source.value), generationError, restoreGeneratedCard }
}
