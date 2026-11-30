<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { Stroke } from '../domain/workspace/types'
import { useI18n } from '../i18n'
const props = defineProps<{ modelValue: Stroke[] }>()
const emit = defineEmits<{ 'update:modelValue': [value: Stroke[]] }>()
const { t } = useI18n()
const canvas = ref<HTMLCanvasElement>(), eraser = ref(false), undo = ref<Stroke[][]>([]), redo = ref<Stroke[][]>([])
let theme: MutationObserver | undefined
let observer: ResizeObserver | undefined, drawing: Stroke | undefined, before: Stroke[] | undefined
let pointer: number | undefined, penUntil = 0, offset = { x: 0, y: 0 }, pan: [number, number] | undefined
const clone = (value: Stroke[]) => value.map(s => ({ ...s, points: s.points.map(p => [...p] as [number, number]) }))
function draw() {
  const el = canvas.value; if (!el) return
  const rect = el.getBoundingClientRect(); if (!rect.width || !rect.height) return
  const ctx = el.getContext('2d'); if (!ctx) return
  const scale = window.devicePixelRatio || 1
  el.width = Math.round(rect.width * scale); el.height = Math.round(rect.height * scale)
  ctx.scale(scale, scale); ctx.clearRect(0, 0, rect.width, rect.height)
  const dark = getComputedStyle(el).color
  ctx.strokeStyle = getComputedStyle(el).borderColor; ctx.lineWidth = .5
  for (let x = offset.x % 20; x < rect.width; x += 20) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, rect.height); ctx.stroke() }
  for (let y = offset.y % 20; y < rect.height; y += 20) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(rect.width, y); ctx.stroke() }
  for (const stroke of [...props.modelValue, ...(drawing ? [drawing] : [])]) {
    ctx.strokeStyle = dark; ctx.fillStyle = dark; ctx.lineWidth = stroke.width; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath()
    stroke.points.forEach(([x, y], i) => { if (i) ctx.lineTo(x + offset.x, y + offset.y); else ctx.moveTo(x + offset.x, y + offset.y) }); ctx.stroke()
    if (stroke.points.length === 1) { const p = stroke.points[0]!; ctx.beginPath(); ctx.arc(p[0] + offset.x, p[1] + offset.y, stroke.width / 2, 0, 2 * Math.PI); ctx.fill() }
  }
}
function point(e: PointerEvent): [number, number] { const r = canvas.value!.getBoundingClientRect(); return [e.clientX - r.left - offset.x, e.clientY - r.top - offset.y] }
function down(e: PointerEvent) {
  if (pointer !== undefined || (e.pointerType === 'mouse' && e.button !== 0)) return
  pointer = e.pointerId; canvas.value?.setPointerCapture(e.pointerId)
  if (e.pointerType === 'touch' && Date.now() < penUntil) { pan = [e.clientX, e.clientY]; return }
  if (e.pointerType === 'pen') penUntil = Date.now() + 30_000
  before = clone(props.modelValue)
  if (eraser.value) erase(point(e))
  else drawing = { color: 'ink', width: 2.5, points: [point(e)] }
  draw()
}
function erase([x, y]: [number, number]) {
  // Distance to each segment avoids gaps when pointer samples are far apart.
  const distance = (p: [number, number], q: [number, number]) => {
    const dx = q[0] - p[0], dy = q[1] - p[1], length = dx * dx + dy * dy
    const u = length ? Math.max(0, Math.min(1, ((x - p[0]) * dx + (y - p[1]) * dy) / length)) : 0
    return Math.hypot(x - p[0] - u * dx, y - p[1] - u * dy)
  }
  emit('update:modelValue', props.modelValue.filter(s => !s.points.some((p, i) => distance(p, s.points[Math.max(0, i - 1)]!) < 12)))
}
function move(e: PointerEvent) {
  if (e.pointerId !== pointer) return
  if (pan) { offset.x += e.clientX - pan[0]; offset.y += e.clientY - pan[1]; pan = [e.clientX, e.clientY] }
  else if (eraser.value) erase(point(e))
  else if (drawing && drawing.points.length < 10000) drawing.points.push(point(e))
  draw()
}
function end(e: PointerEvent) {
  if (e.pointerId !== pointer) return
  if (before) { undo.value = [...undo.value.slice(-49), before]; redo.value = [] }
  if (drawing) emit('update:modelValue', [...props.modelValue, drawing])
  drawing = undefined; before = undefined; pan = undefined; pointer = undefined; draw()
}
function history(direction: 'undo' | 'redo') {
  const from = direction === 'undo' ? undo : redo, to = direction === 'undo' ? redo : undo
  const next = from.value.at(-1); if (!next) return
  to.value.push(clone(props.modelValue)); from.value.pop(); emit('update:modelValue', next)
}
function clear() {
  if (!window.confirm(t('workspace.clearConfirm'))) return
  undo.value.push(clone(props.modelValue)); redo.value = []; emit('update:modelValue', [])
}
watch(() => props.modelValue, draw, { deep: true, flush: 'post' })
onMounted(() => { if (typeof ResizeObserver !== 'undefined') { observer = new ResizeObserver(draw); if (canvas.value) observer.observe(canvas.value) }; theme = new MutationObserver(draw); theme.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'] }); draw() })
onBeforeUnmount(() => { observer?.disconnect(); theme?.disconnect() })
</script>
<template>
  <div class="workspace-drawing">
    <div class="workspace-actions" role="group" :aria-label="t('workspace.drawing')">
      <button type="button" class="btn btn-secondary btn-sm" :aria-pressed="!eraser" @click="eraser = false">{{ t('workspace.pen') }}</button>
      <button type="button" class="btn btn-secondary btn-sm" :aria-pressed="eraser" @click="eraser = true">{{ t('workspace.eraser') }}</button>
      <button type="button" class="btn btn-secondary btn-sm" :disabled="!undo.length" @click="history('undo')">{{ t('workspace.undo') }}</button>
      <button type="button" class="btn btn-secondary btn-sm" :disabled="!redo.length" @click="history('redo')">{{ t('workspace.redo') }}</button>
      <button type="button" class="btn btn-quiet btn-sm" :disabled="!modelValue.length" @click="clear">{{ t('workspace.clear') }}</button>
    </div>
    <canvas ref="canvas" :aria-label="t('workspace.drawingHint')" @pointerdown.prevent="down" @pointermove.prevent="move" @pointerup="end" @pointercancel="end" @lostpointercapture="end" />
    <p class="field-hint">{{ t('workspace.drawingHint') }}</p>
  </div>
</template>
<style scoped>
canvas { display: block; width: 100%; height: 380px; touch-action: none; color: var(--text); border: 1px solid var(--border); border-radius: 12px; background: var(--surface); }
</style>
