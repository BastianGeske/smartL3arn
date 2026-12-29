<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { EditorState } from '@codemirror/state'
import { EditorView, lineNumbers } from '@codemirror/view'
import { HighlightStyle, syntaxHighlighting, defaultHighlightStyle } from '@codemirror/language'
import { cpp } from '@codemirror/lang-cpp'
import { java } from '@codemirror/lang-java'
import { javascript } from '@codemirror/lang-javascript'
import { html } from '@codemirror/lang-html'
import { css } from '@codemirror/lang-css'
const props = defineProps<{ text: string; language?: string }>()
const host = ref<HTMLElement>()
let editor: EditorView | undefined
const colors = HighlightStyle.define(defaultHighlightStyle.specs.map(spec => spec.color ? {
  ...spec, color: spec.color === '#708' ? 'var(--primary)' : spec.color === '#a11' ? 'var(--good)'
    : ['#a50', '#940'].includes(String(spec.color)) ? 'var(--text-muted)' : 'var(--accent)',
} : spec))
function state() {
  const lang = props.language?.toLowerCase()
  const language = ['c', 'cpp', 'c++', 'arduino'].includes(lang ?? '') || (!lang && /\b(?:Serial\.|void\s+|int\s+|float\s+)/.test(props.text)) ? cpp()
    : lang === 'java' ? java() : lang === 'html' ? html() : lang === 'css' ? css()
      : lang && !['js', 'javascript', 'ts', 'typescript'].includes(lang) ? []
        : javascript({ typescript: !lang || ['ts', 'typescript'].includes(lang) })
  return EditorState.create({ doc: props.text, extensions: [
    lineNumbers(), syntaxHighlighting(colors), language,
    EditorState.readOnly.of(true), EditorView.editable.of(false),
    EditorView.contentAttributes.of({ 'aria-label': props.language || 'Code' }),
  ] })
}
onMounted(() => {
  editor = new EditorView({ parent: host.value, state: state() })
  editor.scrollDOM.tabIndex = 0
  editor.scrollDOM.setAttribute('aria-label', props.language || 'Code')
})
watch(() => [props.text, props.language], () => editor?.setState(state()))
onBeforeUnmount(() => editor?.destroy())
</script>
<template>
  <span class="code-block">
    <span class="code-block-heading">{{ language || 'Code' }}</span>
    <span ref="host" class="code-block-editor" />
  </span>
</template>
<style>
.code-block { display: block; min-width: 0; max-width: 100%; margin: 12px 0; border: 1px solid var(--border); border-radius: 10px; overflow: hidden; background: var(--surface-2); color: var(--text); text-align: left; font-weight: 400; letter-spacing: normal; white-space: normal; }
.code-block-heading { display: block; padding: 6px 12px; border-bottom: 1px solid var(--border); color: var(--text-muted); font: 12px/1.5 ui-monospace, SFMono-Regular, Consolas, monospace; }
.code-block-editor { display: block; min-width: 0; }
.code-block .cm-editor { font-size: 14px; }
.code-block .cm-scroller { overflow-x: auto; font-family: ui-monospace, SFMono-Regular, Consolas, monospace; line-height: 1.5; }
.code-block .cm-content { padding: 10px 0; white-space: pre; }
.code-block .cm-line { padding: 0 12px; }
.code-block .cm-gutters { background: transparent; color: var(--text-muted); border-color: var(--border); }
</style>
