<script setup lang="ts">
import { ref } from 'vue'
import type { WrittenCheck } from '../../shared/learning-paths.mjs'
import { useI18n } from '../i18n'
import PathAnswerContent from './PathAnswerContent.vue'

const props = defineProps<{ written: WrittenCheck; answer: string; disabled?: boolean }>()
const emit = defineEmits<{ rate: [met: string[]] }>()
const { t } = useI18n(), met = ref<string[]>([])
</script>

<template>
  <div class="path-self-rating">
    <strong>{{ t('smart.yourAnswer') }}</strong>
    <PathAnswerContent :text="answer" :format="props.written.input" />
    <div class="path-example">
      <strong>{{ t('path.self.reference') }}</strong>
      <PathAnswerContent :text="props.written.reference" :format="props.written.input" format-bold />
    </div>
    <fieldset>
      <legend>{{ t('path.self.hint') }}</legend>
      <label v-for="criterion in props.written.criteria" :key="criterion.id" class="task-choice">
        <input v-model="met" type="checkbox" :value="criterion.id" :disabled="disabled">{{ criterion.description }}
      </label>
    </fieldset>
    <div class="path-actions">
      <button class="btn btn-primary" type="button" :disabled="disabled" @click="emit('rate', met)">{{ t('path.self.submit') }}</button>
    </div>
  </div>
</template>
