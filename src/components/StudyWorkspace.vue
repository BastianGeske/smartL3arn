<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import type { WorkingStep, TaskDefinition } from '../domain/types'
import type { AnswerInsertionTarget, WorkspaceContext } from '../domain/workspace/types'
import { calculate, CalculatorError, displayResult } from '../domain/workspace/calculator'
import { useWorkspace } from '../composables/useWorkspace'
import { getAiBridge } from '../services/ai'
import { AI_TEXT_LIMIT, workingText, taskReferenceAnswer } from '../domain/tasks'
import { useI18n } from '../i18n'
import WorkingSteps from './WorkingSteps.vue'
import WorkspaceDrawing from './WorkspaceDrawing.vue'
import AppIcon from './AppIcon.vue'
const props = withDefaults(defineProps<{
  context: WorkspaceContext; enabled?: boolean; targets?: AnswerInsertionTarget[]; locked?: boolean; workingEnabled?: boolean
  working?: WorkingStep[]; evaluation?: { title: string; question: string; task: TaskDefinition; answer: string }
}>(), { enabled: true, targets: () => [], locked: false, workingEnabled: false })
const emit = defineEmits<{ insert: [target: string, value: string]; working: [steps: WorkingStep[]] }>()
const { t, locale } = useI18n(), uid = useId()
const { document: doc, ready, error, saving, flush, retry } = useWorkspace(computed(() => props.context))
function preference(key: string, fallback: string): string { try { return localStorage.getItem(key) ?? fallback } catch { return fallback } }
const open = ref(preference('workspace.open', 'false') === 'true')
const width = ref(Math.max(360, Math.min(640, Number(preference('workspace.width', '420')) || 420)))
const tab = ref<'notes' | 'drawing' | 'calculator'>('notes'), scientific = ref(false), calcError = ref('')
const targetId = ref(''), replace = ref<{ target: string; value: string }>(), toggle = ref<HTMLButtonElement>()
const checking = ref(false), feedbackError = ref(false), adoptError = ref(false)
const panel = ref<HTMLElement>()
watch(open, async value => { if (value) { await nextTick(); panel.value?.focus() } })
const root = ref<HTMLElement>(), rootWidth = ref(0), dragging = ref(false)
const sideBySide = computed(() => rootWidth.value >= 744)
const maximumWidth = computed(() => Math.max(360, Math.min(640, Math.floor(rootWidth.value - 384))))
const effectiveWidth = computed(() => Math.min(width.value, maximumWidth.value))
let drag: { pointer: number; startX: number; startWidth: number } | undefined
function setWidth(value: number) { width.value = Math.max(360, Math.min(maximumWidth.value, value)) }
function beginResize(event: PointerEvent) {
  if (drag || !sideBySide.value || (event.pointerType === 'mouse' && event.button !== 0)) return
  const handle = event.currentTarget as HTMLElement
  handle.setPointerCapture(event.pointerId)
  handle.focus({ preventScroll: true })
  drag = { pointer: event.pointerId, startX: event.clientX, startWidth: effectiveWidth.value }
  dragging.value = true
}
function moveResize(event: PointerEvent) {
  if (drag?.pointer !== event.pointerId) return
  setWidth(drag.startWidth + drag.startX - event.clientX)
}
function endResize(event: PointerEvent) {
  if (drag?.pointer !== event.pointerId) return
  drag = undefined; dragging.value = false
}
function resizeKey(event: KeyboardEvent) {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
  event.preventDefault()
  setWidth(event.key === 'Home' ? 360 : event.key === 'End' ? maximumWidth.value
    : effectiveWidth.value + (event.key === 'ArrowLeft' ? 1 : -1) * (event.shiftKey ? 40 : 20))
}
watch([open, sideBySide], () => { drag = undefined; dragging.value = false })
let resize: ResizeObserver | undefined
onMounted(() => {
  if (typeof ResizeObserver !== 'undefined') { resize = new ResizeObserver(entries => { rootWidth.value = entries[0]?.contentRect.width ?? 0 }); if (root.value) resize.observe(root.value) }
})
onBeforeUnmount(() => resize?.disconnect())
watch(open, value => { try { localStorage.setItem('workspace.open', String(value)) } catch { /* Session only. */ } })
watch(width, value => { try { localStorage.setItem('workspace.width', String(value)) } catch { /* Session only. */ } })
watch(() => props.context, () => { calcError.value = ''; replace.value = undefined; feedbackError.value = false; checking.value = false }, { deep: true })
watch(() => props.targets, targets => { if (!targets.some(target => target.id === targetId.value)) targetId.value = targets[0]?.id ?? '' }, { immediate: true })
watch(ready, value => {
  if (!value || !props.workingEnabled) return
  if (props.working?.length) doc.value.working = JSON.parse(JSON.stringify(props.working))
  else emit('working', doc.value.working)
})
watch(() => props.working, steps => {
  if (ready.value && steps && JSON.stringify(steps) !== JSON.stringify(doc.value.working)) doc.value.working = JSON.parse(JSON.stringify(steps))
}, { deep: true })
function updateWorking(steps: WorkingStep[]) { doc.value.working = steps; doc.value.feedback = undefined; feedbackError.value = false; emit('working', steps) }
function adopt(steps: WorkingStep[]) {
  const nonempty = steps.filter(s => s.value.trim()).map(step => ({ ...step }))
  if (doc.value.working.length + nonempty.length > 50) { adoptError.value = true; return }
  adoptError.value = false
  updateWorking([...doc.value.working, ...nonempty]); tab.value = 'notes'
}
function solve() {
  try {
    const value = calculate(doc.value.expression, doc.value.angle)
    doc.value.history = [...doc.value.history.slice(-99), { expression: doc.value.expression, value, mode: doc.value.angle }]
    calcError.value = ''
  } catch (e) { calcError.value = t(e instanceof CalculatorError && e.message === 'zero' ? 'workspace.divideZero' : 'workspace.calcInvalid') }
}
function insert(value: number) {
  const target = props.targets.find(target => target.id === targetId.value)
  if (!target || props.locked) return
  const text = String(value)
  if (target.current.trim()) replace.value = { target: target.id, value: text }
  else emit('insert', target.id, text)
}
function confirmReplace() {
  const pending = replace.value
  if (pending && !props.locked && props.targets.some(t => t.id === pending.target)) emit('insert', pending.target, pending.value)
  replace.value = undefined
}
function addNote(value: string) { if (doc.value.notes.length < 50) doc.value.notes.push({ kind: 'text', value }); tab.value = 'notes' }
async function close() { open.value = false; await flush(); await nextTick(); toggle.value?.focus() }
async function evaluateWorking() {
  const context = props.evaluation, snapshot = doc.value, working = workingText(snapshot.working)
  if (!context || !working.trim() || checking.value) return
  snapshot.feedback = undefined; feedbackError.value = false
  const referenceWorking = context.task.kind === 'calculation' ? workingText(context.task.solutionSteps ?? []) : ''
  if (working.length > AI_TEXT_LIMIT || referenceWorking.length > AI_TEXT_LIMIT || !context.answer.trim()) { feedbackError.value = true; return }
  checking.value = true
  const attempt = JSON.stringify(props.context), submitted = JSON.stringify(snapshot.working), answer = context.answer
  const active = () => attempt === JSON.stringify(props.context) && submitted === JSON.stringify(doc.value.working) && answer === props.evaluation?.answer
  try {
    const bridge = getAiBridge(), status = await bridge?.getAiStatus()
    if (!active()) return
    if (!bridge || !status?.available || !status.configured) throw new Error('unavailable')
    const result = await bridge.evaluateAnswer({ deckName: context.title, question: context.question,
      referenceAnswer: taskReferenceAnswer({ front: context.question, back: '', task: context.task }),
      userAnswer: answer, language: locale.value, evaluationScope: 'working', referenceWorking, userWorking: working })
    if (!active()) return
    if (!result.ok || !result.result) throw new Error('unavailable')
    doc.value.feedback = { source: 'openrouter', verdict: result.result.verdict, feedback: result.result.feedback, model: result.result.model }
    await flush()
  } catch { if (active()) feedbackError.value = true }
  finally { if (attempt === JSON.stringify(props.context)) checking.value = false }
}
defineExpose({ evaluateWorking, flush })
const functions = ['sqrt(', 'sin(', 'cos(', 'tan(', 'ln(', 'log(', 'pi', 'e']
</script>
<template>
  <div ref="root" class="study-workspace" :class="{ 'is-open': open && enabled, 'workspace-wide': sideBySide, 'is-resizing': dragging }" :style="{ '--workspace-width': `${effectiveWidth}px` }">
    <div class="study-workspace-content">
      <button v-if="enabled" ref="toggle" class="btn btn-secondary workspace-toggle" type="button" :aria-expanded="open" :aria-controls="uid" @click="open = !open"><AppIcon name="pencil" />{{ t('workspace.title') }}</button>
      <slot :open="open && enabled" />
    </div>
    <div v-if="open && enabled" class="workspace-panel-shell">
      <div v-if="sideBySide" class="workspace-divider" role="separator" tabindex="0" aria-orientation="vertical"
        :aria-label="t('workspace.resize')" :title="t('workspace.resizeHint')"
        :aria-valuemin="360" :aria-valuemax="maximumWidth" :aria-valuenow="effectiveWidth"
        :aria-controls="uid" @pointerdown.prevent="beginResize" @pointermove.prevent="moveResize"
        @pointerup="endResize" @pointercancel="endResize" @lostpointercapture="endResize"
        @keydown.stop="resizeKey" @keyup.stop @dblclick="width = 420">
        <AppIcon name="more-horizontal" :size="18" />
      </div>
    <aside ref="panel" tabindex="-1" :id="uid" class="study-workspace-panel" :aria-label="t('workspace.title')" @keydown.stop @keyup.stop @keydown.esc.stop="close">
      <header class="workspace-heading"><strong>{{ t('workspace.title') }}</strong><button class="btn btn-quiet btn-sm" type="button" :aria-label="t('workspace.close')" @click="close"><AppIcon name="x" /></button></header>
      <p class="field-hint">{{ t('workspace.local') }}</p>
      <div class="workspace-tabs" role="group" :aria-label="t('workspace.title')"><button v-for="name in (['notes', 'drawing', 'calculator'] as const)" :key="name" class="segment-button" type="button" :aria-pressed="tab === name" @click="tab = name">{{ t(`workspace.${name}`) }}</button></div>
      <p v-if="error" class="form-error" role="alert">{{ t('workspace.saveError') }} <button class="btn btn-secondary btn-sm" type="button" @click="retry">{{ t('workspace.retry') }}</button></p>
      <p v-else class="field-hint" role="status">{{ t(!ready ? 'workspace.loading' : saving ? 'workspace.saving' : 'workspace.saved') }}</p>
      <template v-if="ready">
        <section v-show="tab === 'notes'" :aria-label="t('workspace.notes')">
          <WorkingSteps v-model="doc.notes" :label="t('workspace.notes')" :can-adopt="workingEnabled && !locked && doc.working.length < 50" @adopt="adopt([$event])" />
          <button v-if="workingEnabled" class="btn btn-secondary btn-sm" type="button" :disabled="locked || !doc.notes.some(s => s.value.trim()) || doc.working.length >= 50" @click="adopt(doc.notes)">{{ t('workspace.adoptAll') }}</button>
        </section>
        <WorkspaceDrawing v-show="tab === 'drawing'" :key="JSON.stringify(context)" v-model="doc.strokes" />
        <section v-show="tab === 'calculator'" :aria-label="t('workspace.calculator')">
          <form @submit.prevent="solve"><label class="field-label" :for="`${uid}-expression`">{{ t('workspace.expression') }}</label><input :id="`${uid}-expression`" v-model="doc.expression" class="input" inputmode="text" maxlength="500" autocomplete="off" /><div class="workspace-keypad"><button v-for="key in ['7','8','9','/','4','5','6','*','1','2','3','-','0','.', '%','+','(',')','^','sqrt(']" :key="key" class="btn btn-secondary" type="button" @click="doc.expression += key">{{ key }}</button></div><div class="workspace-actions"><button type="submit" class="btn btn-primary">=</button><button type="button" class="btn btn-secondary" @click="doc.expression = ''">C</button><button type="button" class="btn btn-secondary" :aria-expanded="scientific" @click="scientific = !scientific">{{ t('workspace.scientific') }}</button></div></form>
          <div v-if="scientific"><label class="field-label">{{ t('workspace.angle') }}<select v-model="doc.angle" class="select-input"><option>DEG</option><option>RAD</option></select></label><div class="workspace-keypad"><button v-for="fn in functions" :key="fn" class="btn btn-secondary btn-sm" type="button" @click="doc.expression += fn">{{ fn }}</button></div></div>
          <p v-if="calcError" class="form-error" role="alert">{{ calcError }}</p>
          <label v-if="targets.length > 1" class="field-label">{{ t('workspace.target') }}<select v-model="targetId" class="select-input"><option v-for="target in targets" :key="target.id" :value="target.id">{{ target.label }}</option></select></label>
          <div v-if="replace" class="workspace-replace" role="group" :aria-label="t('workspace.replace')"><p>{{ t('workspace.replace') }}</p><button class="btn btn-primary btn-sm" type="button" :disabled="locked" @click="confirmReplace">{{ t('workspace.confirmReplace') }}</button><button class="btn btn-secondary btn-sm" type="button" @click="replace = undefined">{{ t('workspace.cancel') }}</button></div>
          <h3>{{ t('workspace.history') }}</h3><p v-if="!doc.history.length" class="field-hint">{{ t('workspace.historyEmpty') }}</p>
          <ol class="workspace-history"><li v-for="(entry, i) in [...doc.history].reverse()" :key="i"><div class="workspace-equation">{{ entry.expression }} = <strong>{{ displayResult(entry.value) }}</strong> <small>{{ entry.mode }}</small></div><div class="workspace-actions"><button class="btn btn-secondary btn-sm" type="button" @click="doc.expression = String(entry.value)">{{ t('workspace.reuse') }}</button><button class="btn btn-secondary btn-sm" type="button" :disabled="doc.notes.length >= 50" @click="addNote(`${entry.expression} = ${displayResult(entry.value)}`)">{{ t('workspace.toNotes') }}</button><button v-if="targets.length" class="btn btn-secondary btn-sm" type="button" :disabled="locked" @click="insert(entry.value)">{{ t('workspace.toAnswer') }}</button><button v-if="workingEnabled" class="btn btn-secondary btn-sm" type="button" :disabled="locked || doc.working.length >= 50" @click="adopt([{ kind: 'text', value: `${entry.expression} = ${displayResult(entry.value)}` }])">{{ t('workspace.adopt') }}</button></div></li></ol>
        </section>
        <p v-if="adoptError" class="form-error" role="alert">{{ t('workspace.tooManySteps') }}</p>
        <section v-if="workingEnabled" class="workspace-working" :aria-label="t('task.working')"><h3>{{ t('task.working') }}</h3><p class="field-hint">{{ t('workspace.workingHint') }}</p><WorkingSteps :model-value="doc.working" :disabled="locked" :label="t('task.working')" @update:model-value="updateWorking" />
          <template v-if="evaluation"><p class="field-hint">{{ t('workspace.feedbackOnly') }}</p><button class="btn btn-secondary btn-sm" type="button" :disabled="checking || !workingText(doc.working).trim()" @click="evaluateWorking">{{ t(checking ? 'workspace.checking' : 'workspace.checkWorking') }}</button><p v-if="feedbackError" role="status">{{ t('workspace.notEvaluated') }}</p><div v-if="doc.feedback" role="status"><strong>{{ t(`verdict.${doc.feedback.verdict}`) }}</strong><p>{{ doc.feedback.feedback }}</p></div></template>
        </section>
      </template>
    </aside>
    </div>
  </div>
</template>
<style>
.study-workspace { width: 100%; min-width: 0; overflow-anchor: none; }
.workspace-panel-shell { position: sticky; top: 85px; align-self: start; min-width: 0; }
.study-workspace.is-resizing { user-select: none; cursor: col-resize; }
.workspace-divider { position: absolute; z-index: 1; left: -24px; top: 0; bottom: 0; width: 24px; display: flex; justify-content: center; align-items: flex-start; padding-top: 20px; cursor: col-resize; touch-action: none; color: var(--text-muted); border-radius: 8px; }
.workspace-divider .icon { transform: rotate(90deg); }
.workspace-divider:hover, .workspace-divider:focus-visible, .is-resizing .workspace-divider { background: var(--surface-2); color: var(--text); }
.workspace-divider:focus-visible { outline: 2px solid var(--border-strong); outline-offset: -2px; }
.study-workspace-content { min-width: 0; }
.workspace-toggle { margin-bottom: 16px; }
.study-workspace-panel { min-width: 0; padding: 20px; border: 1px solid var(--border); border-radius: 18px; background: var(--surface); color: var(--text); overflow-y: auto; max-height: calc(100dvh - 100px); }
.workspace-heading, .workspace-actions, .workspace-tabs { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 12px; }
.workspace-heading { justify-content: space-between; }
.workspace-tabs > button { flex: 1; }
.workspace-keypad { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; margin: 12px 0; }
.workspace-keypad .btn { min-width: 0; }
.workspace-history { padding: 0; list-style: none; }
.workspace-history li, .workspace-working { border-top: 1px solid var(--border); padding-top: 16px; margin-top: 16px; }
.workspace-equation { overflow-wrap: anywhere; margin-bottom: 8px; }
.workspace-working .working-steps, .study-workspace-panel .working-steps { margin-bottom: 12px; }
.study-workspace.is-open.workspace-wide { display: grid; grid-template-columns: minmax(360px, 1fr) var(--workspace-width); gap: 24px; }
.study-workspace.is-open:not(.workspace-wide) { padding-bottom: 52dvh; }
.study-workspace:not(.workspace-wide) > .workspace-panel-shell { position: static; }
.study-workspace:not(.workspace-wide) > .workspace-panel-shell > .study-workspace-panel { position: fixed; z-index: 70; top: auto; bottom: 0; left: 0; right: 0; height: 50dvh; max-height: 65dvh; border-radius: 20px 20px 0 0; padding: 12px 16px calc(16px + env(safe-area-inset-bottom)); box-shadow: 0 -8px 32px #0002; }
.path-layout > .study-workspace { min-width: 0; grid-column: 1; }
.study-workspace.is-open > .study-workspace-content > .path-layout { grid-template-columns: minmax(0, 1fr); }
.study-workspace.is-open > .study-workspace-content > .path-layout > .path-topic-navigation { grid-column: 1; grid-row: 1; position: static; }
.study-workspace.is-open > .study-workspace-content > .path-layout > .path-study,
.study-workspace.is-open > .study-workspace-content > .path-layout > .study-workspace { grid-column: 1; grid-row: 2; }
.path-layout:has(> .study-workspace) > .path-topic-navigation { grid-column: 2; }
@media (min-width: 1100px) { .path-layout > .study-workspace { grid-row: 1; } }
@media (max-width: 1099px) { .path-layout:has(> .study-workspace) > .path-topic-navigation { grid-column: 1; } }
.study-shell:has(.study-workspace.is-open) { width: min(100%, 1440px); }
.smart-study-main:has(.study-workspace.is-open) { max-width: 1440px; width: 100%; }
@media (min-width: 1100px) {
  .smart-study-shell:has(.study-workspace) { width: min(100%, 1440px); }
  .smart-study-main > .study-workspace:not(.is-open) { display: grid; grid-template-columns: minmax(360px, 1fr) 220px; gap: 24px; }
  .smart-study-main > .study-workspace > .study-workspace-content { position: relative; }
  .smart-study-main > .study-workspace > .study-workspace-content > .workspace-toggle { position: absolute; top: 0; left: calc(100% + 24px); margin: 0; white-space: nowrap; }
  .smart-study-main > .study-workspace.is-open > .study-workspace-content > .workspace-toggle { display: none; }
}
</style>
