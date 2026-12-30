<script setup lang="ts">
import { ref, useId } from 'vue'
import { useI18n } from '../i18n'

defineProps<{ disabled?: boolean }>()
const emit = defineEmits<{ done: [text: string] }>()
const { t } = useI18n(), field = useId(), text = ref('')
</script>

<template>
  <div class="path-opening">
    <label :for="field">{{ t('path.recall.label') }}</label>
    <textarea :id="field" v-model="text" class="textarea" rows="3" maxlength="4000" :disabled="disabled" />
    <div class="path-actions">
      <button class="btn btn-primary" type="button" :disabled="disabled || !text.trim()" @click="emit('done', text)">{{ t('path.recall.show') }}</button>
    </div>
  </div>
</template>
