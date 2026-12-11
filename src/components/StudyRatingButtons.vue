<script setup lang="ts">
import { useI18n } from '../i18n'
import type { Rating } from '../domain/types'

defineProps<{ intervals?: string[]; disabled?: boolean; recommendedRating?: Rating }>()
defineEmits<{ rate: [rating: Rating] }>()
const { t, formatStudyInterval } = useI18n()
const ratings = [{ value: 0, key: 'again' }, { value: 1, key: 'hard' }, { value: 2, key: 'good' }, { value: 3, key: 'easy' }] as const
</script>

<template>
  <div class="study-rating-control">
  <p class="field-hint">{{ t('study.ratingHelp') }}</p>
  <div class="rating-buttons" role="group" :aria-label="t('study.rateAnswer')">
    <button v-for="rating in ratings" :key="rating.key" class="rating-button" :class="[`rating-${rating.key}`, { 'is-recommended': recommendedRating === rating.value }]" type="button" :disabled="disabled" :aria-keyshortcuts="String(rating.value + 1)" @click="$emit('rate', rating.value)">
      <span>{{ t(`rating.${rating.key}`) }} <kbd>{{ rating.value + 1 }}</kbd></span>
      <span v-if="recommendedRating === rating.value" class="rating-recommendation">{{ t('study.recommended') }}</span>
      <strong v-if="intervals || recommendedRating !== rating.value">{{ intervals ? formatStudyInterval(intervals[rating.value] || '') : t('rating.rate') }}</strong>
    </button>
  </div>
  </div>
</template>
