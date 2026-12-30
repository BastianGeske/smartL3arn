<script setup lang="ts">
import type { Activity } from '../../shared/learning-paths.mjs'
import { useI18n } from '../i18n'
import MathContent from './MathContent.vue'

defineProps<{ given: NonNullable<Activity['given']> }>()
const { t } = useI18n()
</script>

<template>
  <div class="path-example path-given">
    <h3>{{ t(given.flawed ? 'path.given.flawed' : 'path.given.title') }}</h3>
    <ol><li v-for="(step, index) in given.steps" :key="index"><MathContent :text="step" format-bold /></li></ol>
  </div>
</template>
