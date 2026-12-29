<script setup lang="ts">
import { useI18n } from '../i18n'
import { useId } from 'vue'
import type { Rating } from '../domain/types'

const props = defineProps<{ intervals?: string[]; disabled?: boolean; recommendedRating?: Rating }>()
const emit = defineEmits<{ rate: [rating: Rating] }>()
const { t, formatStudyInterval } = useI18n()
const shortcutHintId = useId()
const ratings = [{ value: 0, key: 'again' }, { value: 1, key: 'hard' }, { value: 2, key: 'good' }, { value: 3, key: 'easy' }] as const
function keydown(event: KeyboardEvent): void {
  if (props.disabled || event.defaultPrevented || event.isComposing || event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
  if (!['1', '2', '3', '4'].includes(event.key)) return
  event.preventDefault()
  event.stopPropagation()
  emit('rate', (Number(event.key) - 1) as Rating)
}
</script>

<template>
  <div class="study-rating-control">
  <p class="field-hint">{{ t('study.ratingHelp') }}</p>
  <p :id="shortcutHintId" class="field-hint rating-shortcut-hint">{{ t('study.ratingShortcuts') }}</p>
  <div class="rating-buttons" role="group" :aria-label="t('study.rateAnswer')" :aria-describedby="shortcutHintId" @keydown="keydown">
    <button v-for="rating in ratings" :key="rating.key" class="rating-button" :class="[`rating-${rating.key}`, { 'is-recommended': recommendedRating === rating.value }]" type="button" :disabled="disabled" :aria-keyshortcuts="String(rating.value + 1)" @click="$emit('rate', rating.value)">
      <span>{{ t(`rating.${rating.key}`) }} <kbd>{{ rating.value + 1 }}</kbd></span>
      <span v-if="recommendedRating === rating.value" class="rating-recommendation">{{ t('study.recommended') }}</span>
      <strong v-if="intervals || recommendedRating !== rating.value">{{ intervals ? formatStudyInterval(intervals[rating.value] || '') : t('rating.rate') }}</strong>
    </button>
  </div>
  </div>
</template>
