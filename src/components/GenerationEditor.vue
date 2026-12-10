<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { normalizeTask, taskSolution } from '../../shared/tasks.mjs'
import { generateTask } from '../../shared/generation.mjs'
import type { TaskDefinition } from '../domain/types'
import { useI18n } from '../i18n'
import MathContent from './MathContent.vue'
const task = defineModel<Extract<TaskDefinition, { kind: 'calculation' }>>({ required: true })
const props = defineProps<{ front: string }>()
const { t } = useI18n()
const seed = ref(1)
function enable(enabled: boolean) {
  if (!enabled) { delete task.value.generation; return }
  const a = task.value.answer
  task.value.generation = { parameters: { a: { min: 1, max: 10 } }, answer: a.kind === 'number' ? { kind: a.kind, expression: 'a' } : a.kind === 'fraction' ? { kind: a.kind, numerator: 'a', denominator: '2' } : a.kind === 'quantity' ? { kind: a.kind, expressions: a.pairs.map(() => 'a') } : { kind: a.kind, template: '{a}x' } }
}
function rename(old: string, name: string) {
  const params = task.value.generation!.parameters
  if (name === old || !/^[A-Za-z][A-Za-z0-9]*$/.test(name) || Object.hasOwn(params, name)) return
  const range = params[old]!
  delete params[old]; params[name] = range
}
function add() {
  const params = task.value.generation!.parameters
  let n = 1; while (Object.hasOwn(params, `a${n}`)) n++
  params[`a${n}`] = { min: 1, max: 10 }
}
watch(() => task.value.answer.kind === 'quantity' ? task.value.answer.pairs.length : 0, length => {
  const a = task.value.generation?.answer
  if (a?.kind === 'quantity') a.expressions = Array.from({ length }, (_, i) => a.expressions[i] ?? 'a')
})
const preview = computed(() => {
  try {
    const normalized = normalizeTask(task.value, props.front)
    if (normalized.kind !== 'calculation') return null
    const result = generateTask(normalized, props.front, seed.value)
    return { question: result.front, solution: taskSolution(result.task, result.front)! }
  } catch { return null }
})
</script>
<template>
  <details class="task-details">
    <summary>{{ t('task.generation') }}</summary>
    <label><input type="checkbox" :checked="!!task.generation" @change="enable(($event.target as HTMLInputElement).checked)" />{{ t('task.generation') }}</label>
    <template v-if="task.generation">
      <p class="field-hint">{{ t('task.generationHint') }}</p>
      <div v-for="(range, name) in task.generation.parameters" :key="name" class="task-edit-row">
        <input class="input" :value="name" :aria-label="t('task.parameterName')" @change="rename(String(name), ($event.target as HTMLInputElement).value)" />
        <input v-model.number="range.min" class="input" type="number" min="-1000000" max="1000000" :aria-label="t('task.rangeMin')" />
        <input v-model.number="range.max" class="input" type="number" min="-1000000" max="1000000" :aria-label="t('task.rangeMax')" />
        <button type="button" class="btn btn-quiet" :aria-label="t('task.remove')" @click="delete task.generation.parameters[name]">×</button>
      </div>
      <button type="button" class="btn btn-secondary btn-sm" :disabled="Object.keys(task.generation.parameters).length >= 10" @click="add">{{ t('task.parameters') }} +</button>
      <label v-if="task.generation.answer.kind === 'number'">{{ t('task.expression') }}<input v-model="task.generation.answer.expression" class="input" maxlength="500" /></label>
      <template v-else-if="task.generation.answer.kind === 'fraction'">
        <label>{{ t('task.numerator') }}<input v-model="task.generation.answer.numerator" class="input" maxlength="500" /></label>
        <label>{{ t('task.denominator') }}<input v-model="task.generation.answer.denominator" class="input" maxlength="500" /></label>
      </template>
      <template v-else-if="task.generation.answer.kind === 'quantity'">
        <label v-for="(_, i) in task.generation.answer.expressions" :key="i">{{ t('task.expression') }} {{ i + 1 }}<input v-model="task.generation.answer.expressions[i]" class="input" maxlength="500" /></label>
      </template>
      <label v-else>{{ t('task.expression') }}<input v-model="task.generation.answer.template" class="input" maxlength="4000" /></label>
      <p class="field-label">{{ t('task.preview') }}</p>
      <template v-if="preview"><MathContent :text="preview.question" /><hr /><MathContent :text="preview.solution" /></template>
      <p v-else role="alert">{{ t('task.generationError') }}</p>
      <button type="button" class="btn btn-secondary btn-sm" @click="seed++">{{ t('task.redraw') }}</button>
    </template>
  </details>
</template>
