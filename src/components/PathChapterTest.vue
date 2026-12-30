<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import { usePathDraftWrite } from '../composables/usePathDraftWrite'
import { explanationTask, pathKey, recognitionTask, type SavedPath } from '../../shared/learning-paths.mjs'
import { chapterTestPosition, editChapterTest, gradeChapterTest, nextChapterCase, rateChapterCase, startChapterRating } from '../domain/pathChapters'
import { reviewAnswerError } from '../domain/pathReview'
import type { StudyResponse } from '../domain/types'
import { useI18n } from '../i18n'
import { useLibraryStore } from '../stores/library'
import MathContent from './MathContent.vue'
import PathFeedback from './PathFeedback.vue'
import PathRecallGate from './PathRecallGate.vue'
import PathSelfRating from './PathSelfRating.vue'
import TaskQuestion from './TaskQuestion.vue'
import TaskResponse from './TaskResponse.vue'

const props = defineProps<{ row: SavedPath }>()
const { t } = useI18n(), library = useLibraryStore()
const pos = computed(() => chapterTestPosition(props.row))
const caseKey = computed(() => JSON.stringify([pos.value.test?.queue, pos.value.test?.activityId]))
const answer = ref<StudyResponse>(), error = ref(''), busy = ref(false), heading = ref<HTMLElement>()
watch(caseKey, async () => {
  answer.value = pos.value.test?.draft
  error.value = ''
  await nextTick()
  heading.value?.focus()
}, { immediate: true })

function report(reason: unknown) { error.value = reason instanceof Error ? reason.message : t('path.saveFailed') }
const path = pathKey(props.row.content)
const { flush, queue } = usePathDraftWrite<{ id: string; draft: StudyResponse; backup?: undefined }>(async edit => {
  await library.updatePath(path, row => editChapterTest(row, { draft: edit.draft }, edit.id))
}, report)
async function saveBeforeLeaving() {
  try { await flush() } catch (reason) { report(reason); return false }
}
onBeforeRouteLeave(saveBeforeLeaving)
onBeforeRouteUpdate(saveBeforeLeaving)
function edit(value: StudyResponse) {
  answer.value = value
  error.value = ''
  queue({ id: pos.value.activity!.id, draft: value })
}
async function run(action: (row: SavedPath) => SavedPath['progress']) {
  if (busy.value) return
  busy.value = true
  try {
    await flush()
    await library.updatePath(path, action)
  } catch (reason) { report(reason) }
  finally { busy.value = false }
}
function check(reveal = false) {
  const activity = pos.value.activity, value = answer.value
  if (!activity || !value) return
  const invalid = !reveal && reviewAnswerError(activity.task, value)
  if (invalid) { error.value = t(invalid); return }
  return run(row => gradeChapterTest(row, value, reveal))
}
</script>

<template>
  <section v-if="pos.test && pos.goal && pos.activity && pos.chapter" class="path-study path-chapter-test">
    <header class="path-step-heading">
      <p class="page-kicker">{{ t('path.chapter.title') }} · {{ pos.chapter.title }}</p>
      <h2 ref="heading" tabindex="-1">{{ pos.goal.goal }}</h2>
      <p v-if="pos.earlier">{{ t('path.chapter.earlier') }}</p>
      <p>{{ t('path.chapter.left', { count: pos.test.queue.length, total: pos.test.total }) }}</p>
    </header>
    <template v-if="explanationTask(pos.activity.task)">
      <template v-if="!pos.test.result">
        <PathSelfRating v-if="pos.test.selfRating !== undefined" :key="caseKey" :written="pos.activity.written!" :answer="pos.test.selfRating"
          :disabled="busy" @rate="met => run(row => rateChapterCase(row, met))" />
        <template v-else-if="answer?.kind === 'text'">
          <label for="chapter-explanation"><MathContent :text="pos.activity.written!.question" format-bold /></label>
          <textarea id="chapter-explanation" class="textarea" rows="5" maxlength="4000" :value="answer.value" :disabled="busy"
            @input="edit({ kind: 'text', value: ($event.target as HTMLTextAreaElement).value })" />
        </template>
      </template>
    </template>
    <template v-else>
    <TaskQuestion v-if="pos.activity.task.kind !== 'cloze'" :card="{ front: pos.activity.question, task: pos.activity.task }" interactive format-bold />
    <PathRecallGate v-if="recognitionTask(pos.activity.task) && pos.test.recall === undefined && !pos.test.result" :key="caseKey"
      :disabled="busy" @done="text => run(row => editChapterTest(row, { recall: text }, pos.activity!.id))" />
    <template v-else>
      <p v-if="pos.test.recall !== undefined" class="path-opening">{{ t('path.recall.yours') }}: {{ pos.test.recall }}</p>
      <TaskResponse v-if="answer" :key="caseKey" :front="pos.activity.question" :task="pos.activity.task" :model-value="answer"
        construct-order :disabled="busy || !!pos.test.result" format-bold @update:model-value="edit" @submit="check()" />
    </template>
    </template>
    <p v-if="pos.test.assisted && !pos.test.result" role="status">{{ t('path.round.assisted') }}</p>
    <template v-if="pos.test.result">
      <PathFeedback :activity="pos.activity" :result="pos.test.result" />
      <template v-if="pos.test.result.verdict !== 'correct'">
        <p role="status">{{ t(pos.earlier ? 'path.chapter.earlierMiss' : 'path.chapter.again') }}</p>
        <div class="path-example">
          <MathContent :text="pos.goal.explanation" format-bold />
          <h3>{{ t('path.worked') }}</h3><MathContent :text="pos.goal.example" format-bold />
        </div>
      </template>
    </template>
    <p v-if="error" class="path-notice" role="status">{{ error }}</p>
    <div class="path-actions">
      <button v-if="pos.test.result" class="btn btn-primary" :disabled="busy" @click="run(nextChapterCase)">{{ t('path.chapter.next') }}</button>
      <button v-else-if="explanationTask(pos.activity.task) && pos.test.selfRating === undefined" class="btn btn-primary"
        :disabled="busy || answer?.kind !== 'text' || !answer.value.trim()" @click="run(row => startChapterRating(row, pos.activity!.id))">{{ t('path.self.start') }}</button>
      <template v-else-if="!explanationTask(pos.activity.task) && (!recognitionTask(pos.activity.task) || pos.test.recall !== undefined)">
        <button class="btn btn-primary" :disabled="busy" @click="check()">{{ t('path.submit') }}</button>
        <button class="btn btn-quiet" :disabled="busy" @click="check(true)">{{ t('path.solution') }}</button>
      </template>
    </div>
  </section>
</template>
