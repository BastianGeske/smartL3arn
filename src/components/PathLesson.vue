<script setup lang="ts">
import { computed, nextTick, ref, useId } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import type { LessonWork, Objective } from '../../shared/learning-paths.mjs'
import { usePathDraftWrite } from '../composables/usePathDraftWrite'
import { position } from '../domain/learningPath'
import { lessonParts } from '../domain/lessonParts'
import { useI18n } from '../i18n'
import { useLibraryStore } from '../stores/library'
import MathContent from './MathContent.vue'

const props = defineProps<{ path: string; goal: Objective; work?: LessonWork; disabled?: boolean; skippable?: boolean }>()
const emit = defineEmits<{ save: [work: LessonWork]; start: []; skip: []; error: [reason: unknown] }>()
const { t } = useI18n(), library = useLibraryStore()
const openingId = useId(), checkpointId = useId(), summaryId = useId()
const opening = ref(props.work?.guess ?? ''), summary = ref(props.work?.explain ?? '')
const checkpoint = ref(props.work?.draft ?? ''), confidence = ref<LessonWork['confidence']>(props.work?.confidence)
const current = ref<HTMLElement>()
const met = ref<string[]>([])

const parts = computed(() => lessonParts(props.goal.explanation))
const steps = computed(() => props.goal.exampleSteps)
/** Explanation parts plus the worked example, step by step where the author provides steps. */
const total = computed(() => parts.value.length + (steps.value?.length ?? 1))
const shown = computed(() => props.work?.shown ?? 1)
const asking = computed(() => !!props.goal.opening && props.work?.opening === undefined)
const done = computed(() => props.work?.summary !== undefined)
const recalling = computed(() => !done.value && shown.value > total.value)
const visible = computed(() => done.value ? total.value : Math.min(shown.value, total.value))
/** The short recall sits between the explanation and the example. */
const stopped = computed(() => !!props.goal.checkpoint && props.work?.checkpoint === undefined && !done.value && visible.value >= parts.value.length)
const levels = ['sure', 'partly', 'unsure'] as const

// Unsent answers survive leaving the lesson.
const { flush, queue } = usePathDraftWrite<{ patch: Partial<LessonWork>; backup?: undefined }>(async ({ patch }) => {
  await library.updatePath(props.path, row => {
    const p = row.progress
    if (position(row).goal?.id === props.goal.id) return p.phase !== 'lesson' ? p : { ...p, lessonWork: { shown: 1, ...p.lessonWork, ...patch } }
    // The topic was switched while the last keystrokes were still waiting.
    return { ...p, pausedObjectives: p.pausedObjectives?.map(entry => entry.objectiveId !== props.goal.id || entry.step.phase !== 'lesson'
      ? entry : { ...entry, step: { ...entry.step, lessonWork: { shown: 1, ...entry.step.lessonWork, ...patch } } }) }
  })
}, reason => emit('error', reason))
async function saveBeforeLeaving() {
  try { await flush() } catch (reason) { emit('error', reason); return false }
}
onBeforeRouteLeave(saveBeforeLeaving)
onBeforeRouteUpdate(saveBeforeLeaving)

async function save(patch: Partial<LessonWork>) {
  if (await saveBeforeLeaving() === false) return
  emit('save', { shown: shown.value, ...props.work, ...patch })
  await nextTick()
  current.value?.focus()
}
</script>

<template>
  <div v-if="asking" class="path-opening">
    <h3>{{ t('path.lesson.guess') }}</h3>
    <MathContent :text="goal.opening!.question" format-bold />
    <label :for="openingId">{{ t('path.lesson.guessHint') }}</label>
    <textarea :id="openingId" v-model="opening" class="textarea" rows="3" maxlength="4000" :disabled="disabled" @input="queue({ patch: { guess: opening } })" />
    <div class="path-actions">
      <button class="btn btn-primary" type="button" :disabled="disabled || !opening.trim()" @click="save({ opening })">{{ t('path.showLesson') }}</button>
      <button v-if="skippable" class="btn btn-quiet btn-sm" type="button" :disabled="disabled" @click="emit('skip')">{{ t('path.lesson.skip') }}</button>
    </div>
  </div>
  <template v-else>
    <template v-if="!recalling">
      <div v-if="goal.opening" ref="current" tabindex="-1" class="path-opening">
        <h3>{{ t('path.openingAnswer') }}</h3>
        <p>{{ t('path.recall.yours') }}: {{ work?.opening }}</p>
        <MathContent :text="goal.opening.answer" format-bold />
      </div>
      <MathContent v-for="(part, index) in parts.slice(0, visible)" :key="index" class="path-lesson-part" :text="part" format-bold />
      <div v-if="work?.checkpoint !== undefined && goal.checkpoint" class="path-opening">
        <MathContent :text="goal.checkpoint.question" format-bold />
        <p>{{ t('path.recall.yours') }}: {{ work.checkpoint }}</p>
        <MathContent :text="goal.checkpoint.answer" format-bold />
      </div>
      <div v-if="visible > parts.length && !stopped" class="path-example">
        <h3>{{ t('path.worked') }}</h3>
        <ol v-if="steps" class="path-steps-example">
          <li v-for="(step, index) in steps.slice(0, visible - parts.length)" :key="index">
            <MathContent :text="step.text" format-bold />
            <p><strong>{{ t('path.lesson.why') }}</strong> <MathContent :text="step.why" format-bold /></p>
          </li>
        </ol>
        <MathContent v-else :text="goal.example" format-bold />
      </div>
    </template>
    <div v-if="stopped" class="path-opening">
      <MathContent :text="goal.checkpoint!.question" format-bold />
      <label :for="checkpointId">{{ t('path.lesson.checkpoint') }}</label>
      <textarea :id="checkpointId" v-model="checkpoint" class="textarea" rows="3" maxlength="4000" :disabled="disabled" @input="queue({ patch: { draft: checkpoint } })" />
      <div class="path-actions">
        <button class="btn btn-primary" type="button" :disabled="disabled || !checkpoint.trim()" @click="save({ checkpoint })">{{ t('path.lesson.compare') }}</button>
      </div>
    </div>
    <form v-else-if="recalling" class="path-opening" @submit.prevent="save({ summary, confidence })">
      <label :for="summaryId">{{ t('path.lesson.explain') }}</label>
      <textarea :id="summaryId" v-model="summary" class="textarea" rows="4" maxlength="4000" :disabled="disabled" @input="queue({ patch: { explain: summary } })" />
      <fieldset class="path-confidence">
        <legend>{{ t('path.lesson.confidence') }}</legend>
        <label v-for="level in levels" :key="level" class="task-choice">
          <input v-model="confidence" type="radio" :name="summaryId" :value="level" @change="queue({ patch: { confidence: level } })">{{ t(`path.confidence.${level}`) }}
        </label>
      </fieldset>
      <div class="path-actions">
        <button class="btn btn-primary" type="submit" :disabled="disabled || !summary.trim() || !confidence">{{ t('path.lesson.compare') }}</button>
      </div>
    </form>
    <template v-else-if="done">
      <div class="path-opening">
        <h3>{{ t('path.lesson.yourExplanation') }}</h3>
        <p>{{ work!.summary }}</p>
        <fieldset v-if="goal.keyPoints" class="path-key-points">
          <legend>{{ t('path.lesson.keyPoints') }}</legend>
          <label v-for="point in goal.keyPoints" :key="point" class="task-choice">
            <input v-model="met" type="checkbox" :value="point"><MathContent :text="point" format-bold />
          </label>
        </fieldset>
      </div>
      <details><summary>{{ t('path.source') }}</summary><p><MathContent :text="goal.source" format-bold /></p><p><MathContent :text="goal.evidence" format-bold /></p></details>
      <div class="path-actions">
        <button class="btn btn-primary" type="button" :disabled="disabled" @click="emit('start')">{{ t('path.toPractice') }}</button>
      </div>
    </template>
    <div v-else class="path-actions">
      <button class="btn btn-primary" type="button" :disabled="disabled" @click="save({ shown: visible + 1 })">
        {{ t(visible < total ? 'path.lesson.more' : 'path.lesson.recall') }}
      </button>
    </div>
    <div v-if="skippable && !done" class="path-actions">
      <button class="btn btn-quiet btn-sm" type="button" :disabled="disabled" @click="emit('skip')">{{ t('path.lesson.skip') }}</button>
    </div>
  </template>
</template>
