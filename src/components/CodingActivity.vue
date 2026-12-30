<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import { pathKey, type Activity, type CodingDraft, type Objective, type PathAnswerResult, type SavedPath } from '../../shared/learning-paths.mjs'
import { normalizeCodingFiles, type CodingLanguage, type CodingRun } from '../../shared/coding.mjs'
import { codingResult } from '../domain/codingProgress'
import { runCoding } from '../services/coding/runner'
import { createPreview, renderPreview } from '../services/coding/web'
import { useLibraryStore } from '../stores/library'
import { usePathDraftWrite } from '../composables/usePathDraftWrite'
import { recordContact } from '../domain/pathEvidence'
import { useI18n } from '../i18n'
const CodingEditor = defineAsyncComponent(() => import('./CodingEditor.vue'))
import MathContent from './MathContent.vue'
const props = withDefaults(defineProps<{ row: SavedPath; objective: Objective; activity: Activity; scope: CodingDraft['scope']; disabled?: boolean; allowRestart?: boolean; assisted?: boolean }>(), { allowRestart: true })
const emit = defineEmits<{ submit: [result: PathAnswerResult]; restart: []; unavailable: []; available: []; solution: [] }>()
const { t } = useI18n(), library = useLibraryStore()
const task = props.activity.coding!, path = pathKey(props.row.content)
const fingerprint = JSON.stringify(task)
const backupKey = 'smartL3arn:coding:' + path + ':' + props.scope + ':' + props.activity.id
const saved = () => props.row.progress.codingDrafts?.find(d => d.activityId === props.activity.id && d.scope === props.scope)
const fresh = (): CodingDraft => ({ activityId: props.activity.id, scope: props.scope, files: { ...task.files }, selected: task.language === 'css' ? 'style.css' : Object.keys(task.files)[0]!, assisted: false, attempt: (saved()?.attempt ?? -1) + 1, fingerprint })
const draft = ref<CodingDraft>(saved()?.fingerprint === fingerprint ? { ...saved()!, files: { ...saved()!.files } } : fresh())
// Vue proxies cannot be structuredCloned. Copy the flat draft and its files.
if (saved()?.fingerprint === fingerprint) draft.value = { ...saved()!, files: { ...saved()!.files } }
const running = ref(false), error = ref(''), run = ref<CodingRun>(), help = ref<'hint' | 'solution' | 'lesson'>()
const preview = ref<HTMLElement>()
let controller: AbortController | undefined, serial = 0
function report(reason: unknown) { error.value = reason instanceof Error ? reason.message : String(reason) }
interface Edit { draft: CodingDraft; backup?: { id: string; bases: string[] } }
const { flush, queue } = usePathDraftWrite<Edit>(async edit => {
  await library.updatePath(path, ({ progress }) => ({ ...progress, codingDrafts: [
    ...(progress.codingDrafts ?? []).filter(d => d.activityId !== props.activity.id || d.scope !== props.scope), edit.draft,
  ] }))
  try { const pending = JSON.parse(localStorage.getItem(backupKey) ?? 'null'); if (pending?.id === edit.backup?.id) localStorage.removeItem(backupKey) } catch { /* Safe to retain an obsolete backup. */ }
}, report)
function store() {
  const copy = { ...draft.value, files: { ...draft.value.files } }
  const id = crypto.randomUUID()
  let backup
  try { localStorage.setItem(backupKey, JSON.stringify({ id, base: saved() ?? null, draft: copy })); backup = { id, bases: [] } }
  catch { /* The draft writer keeps its unload warning while storage is unavailable. */ }
  queue({ draft: copy, backup })
}
onMounted(() => {
  try {
    const backup = JSON.parse(localStorage.getItem(backupKey) ?? 'null')
    const value = backup?.draft as CodingDraft | undefined
    if (value?.fingerprint === fingerprint && value.activityId === props.activity.id && value.scope === props.scope
      && typeof value.assisted === 'boolean' && Number.isSafeInteger(value.attempt) && value.attempt >= 0
      && JSON.stringify(backup.base) === JSON.stringify(saved() ?? null)) {
      const files = normalizeCodingFiles(value.files)
      if (Object.keys(files).sort().join() === Object.keys(task.files).sort().join() && value.selected in files) { draft.value = { ...value, files }; store() }
    }
  } catch { /* Ignore malformed recovery data. */ }
})
async function beforeLeave() { stop(); try { await flush(); return true } catch (reason) { report(reason); return false } }
onBeforeRouteLeave(beforeLeave); onBeforeRouteUpdate(beforeLeave)
defineExpose({ saveBeforeLeaving: beforeLeave })
onBeforeUnmount(() => stop())
function stop() { serial++; controller?.abort(); running.value = false }
function edit(source: string) { stop(); error.value = ''; draft.value.files[draft.value.selected] = source; run.value = undefined; preview.value?.replaceChildren(); store() }
function select(name: string) { draft.value.selected = name; store() }
const editorLanguage = computed<CodingLanguage>(() => draft.value.selected.endsWith('.css') ? 'css' : draft.value.selected.endsWith('.html') ? 'html' : task.language)
async function execute() {
  if (running.value || props.disabled) return
  const request = ++serial
  controller = new AbortController(); running.value = true; error.value = ''; run.value = undefined
  try {
    await flush()
    if (request !== serial) return
    const result = await runCoding(task, { ...draft.value.files }, controller.signal)
    if (request !== serial) return
    run.value = result
    if (result.status === 'unavailable') emit('unavailable')
    else if (result.status === 'complete') emit('available')
    const checked = codingResult(props.activity, { ...draft.value, assisted: draft.value.assisted || !!props.assisted }, result)
    if (checked) emit('submit', checked)
    if (['html', 'css'].includes(task.language)) {
      await nextTick()
      if (request !== serial || !preview.value) return
      const frame = createPreview()
      const render = renderPreview(frame, task, draft.value.files, controller.signal)
      preview.value.replaceChildren(frame)
      await render
    }
  } catch (reason) { if (request === serial) report(reason) }
  finally { if (request === serial) running.value = false }
}
async function showHelp(kind: 'hint' | 'solution' | 'lesson') {
  stop()
  draft.value.assisted = true; store()
  try { await flush(); await library.updatePath(path, ({ progress }) => recordContact(progress, props.objective.id, kind === 'hint' ? 'practice' : kind)); help.value = kind; if (kind === 'solution') emit('solution') }
  catch (reason) { report(reason) }
}
function restart() { stop(); draft.value = { ...fresh(), attempt: draft.value.attempt + 1 }; help.value = undefined; run.value = undefined; preview.value?.replaceChildren(); store(); emit('restart') }
</script>
<template>
  <section class="coding-activity">
    <MathContent :text="task.question ?? activity.question" format-bold />
    <p class="page-kicker">{{ task.language }} · {{ t('coding.local') }}</p>
    <nav class="coding-files" :aria-label="t('coding.files')"><button v-for="name in Object.keys(draft.files)" :key="name" type="button" class="btn btn-secondary btn-sm" :aria-pressed="draft.selected === name" @click="select(name)">{{ name }}</button></nav>
    <CodingEditor :key="draft.selected" :model-value="draft.files[draft.selected]!" :language="editorLanguage" :label="draft.selected" :max-length="20000 - Object.entries(draft.files).filter(([name]) => name !== draft.selected).reduce((sum, [, source]) => sum + source.length, 0)" :disabled="disabled || running" @update:model-value="edit" @limit="error = t('coding.tooLong')" />
    <p>{{ t(draft.assisted || assisted ? 'coding.supported' : 'coding.independent') }}</p>
    <div class="path-actions">
      <button class="btn btn-primary" :disabled="disabled || running" @click="execute">{{ t('coding.run') }}</button>
      <button v-if="running" class="btn btn-secondary" @click="stop">{{ t('coding.stop') }}</button>
      <button class="btn btn-secondary" :disabled="!allowRestart || running" @click="restart">{{ t('coding.restart') }}</button>
    </div>
    <p v-if="running" role="status">{{ t('coding.running') }}</p>
    <p v-if="error" role="alert">{{ error }}</p>
    <section v-if="run" aria-live="polite">
      <p>{{ t(`coding.status.${run.status}`) }}</p><pre v-if="run.diagnostics">{{ run.diagnostics }}</pre>
      <ul><li v-for="test in run.tests" :key="test.id"><strong>{{ test.passed ? '✓' : '×' }} {{ test.id }}</strong>
        <details><summary>{{ t('coding.output') }}</summary><pre>{{ test.actual || '∅' }}</pre><p>{{ t('coding.expected') }}</p><pre>{{ test.expected || '∅' }}</pre></details>
      </li></ul>
    </section>
    <div ref="preview" class="coding-preview" />
    <div class="path-actions"><button class="btn btn-quiet btn-sm" :disabled="disabled || running" @click="showHelp('hint')">{{ t('path.hint') }}</button><button class="btn btn-quiet btn-sm" :disabled="disabled || running" @click="showHelp('lesson')">{{ t('path.reread') }}</button><button class="btn btn-quiet btn-sm" :disabled="disabled || running" @click="showHelp('solution')">{{ t('path.solution') }}</button></div>
    <div v-if="help" class="path-example"><MathContent v-if="help === 'solution'" :text="activity.solution" /><template v-else-if="help === 'lesson'"><MathContent :text="objective.explanation" format-bold /><MathContent :text="objective.example" format-bold /></template><MathContent v-else :text="activity.hint" format-bold /></div>
  </section>
</template>
<style>
.coding-activity { display: grid; gap: 12px; min-width: 0; }
.coding-files { display: flex; flex-wrap: wrap; gap: 8px; }
.coding-files [aria-pressed="true"] { background: var(--primary-soft); border-color: var(--primary); color: var(--primary); }
.coding-activity pre { max-height: 260px; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; }
.coding-preview:empty { display: none; }
.coding-preview iframe { width: 100%; min-height: 240px; border: 1px solid var(--border); border-radius: 10px; background: white; }
</style>
