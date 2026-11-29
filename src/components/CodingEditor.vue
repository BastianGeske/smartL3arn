<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { EditorState, Compartment } from '@codemirror/state'
import { EditorView, keymap, lineNumbers, highlightActiveLine } from '@codemirror/view'
import { defaultKeymap, history, historyKeymap, indentWithTab, indentLess } from '@codemirror/commands'
import { HighlightStyle, syntaxHighlighting, defaultHighlightStyle } from '@codemirror/language'
import { cpp } from '@codemirror/lang-cpp'
import { java } from '@codemirror/lang-java'
import { javascript } from '@codemirror/lang-javascript'
import { html } from '@codemirror/lang-html'
import { css } from '@codemirror/lang-css'
import type { CodingLanguage } from '../../shared/coding.mjs'
const props = defineProps<{ modelValue: string; language: CodingLanguage; label: string; disabled?: boolean; maxLength: number }>()
const emit = defineEmits<{ 'update:modelValue': [value: string]; limit: [] }>()
const host = ref<HTMLElement>()
const editable = new Compartment()
let editor: EditorView | undefined
let escapeTab = false
const colors = HighlightStyle.define(defaultHighlightStyle.specs.map(spec => spec.color ? {
  ...spec, color: spec.color === '#708' ? 'var(--primary)' : spec.color === '#a11' ? 'var(--good)'
    : ['#a50', '#940'].includes(String(spec.color)) ? 'var(--text-muted)' : 'var(--accent)',
} : spec))
const language = () => ['c', 'cpp'].includes(props.language) ? cpp() : props.language === 'java' ? java()
  : props.language === 'html' ? html() : props.language === 'css' ? css() : javascript({ typescript: props.language === 'typescript' })
onMounted(() => {
  editor = new EditorView({ parent: host.value, state: EditorState.create({ doc: props.modelValue, extensions: [
    lineNumbers(), highlightActiveLine(), history(), syntaxHighlighting(colors), language(),
    keymap.of([...defaultKeymap, ...historyKeymap]),
    keymap.of([{ key: 'Escape', run: () => { escapeTab = true; return false } },
      { key: 'Tab', run: view => { if (escapeTab) { escapeTab = false; return false }; return indentWithTab.run!(view) } },
      { key: 'Shift-Tab', run: view => { if (escapeTab) { escapeTab = false; return false }; return indentLess(view) } }]),
    editable.of([EditorView.editable.of(!props.disabled), EditorState.readOnly.of(!!props.disabled)]),
    EditorView.contentAttributes.of({ 'aria-label': props.label, spellcheck: 'false', autocapitalize: 'off' }),
    EditorState.transactionFilter.of(transaction => {
      if (transaction.newDoc.length <= props.maxLength) return transaction
      emit('limit')
      return []
    }),
    EditorView.updateListener.of(update => { if (update.docChanged && update.state.doc.toString() !== props.modelValue) emit('update:modelValue', update.state.doc.toString()) }),
    EditorView.lineWrapping,
  ] }) })
})
watch(() => props.modelValue, value => { if (editor && editor.state.doc.toString() !== value) editor.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert: value } }) })
watch(() => props.disabled, value => editor?.dispatch({ effects: editable.reconfigure([EditorView.editable.of(!value), EditorState.readOnly.of(!!value)]) }))
onBeforeUnmount(() => editor?.destroy())
</script>
<template><div ref="host" class="coding-editor" /></template>
<style>
.coding-editor { border: 1px solid var(--border); border-radius: 10px; overflow: hidden; background: var(--surface); color: var(--text); }
.coding-editor .cm-editor { min-height: 200px; max-height: 450px; font-size: 14px; }
.coding-editor .cm-scroller { overflow: auto; font-family: ui-monospace, SFMono-Regular, Consolas, monospace; }
.coding-editor .cm-gutters { background: transparent; color: var(--text-muted); border-color: var(--border); }
.coding-editor .cm-activeLine { background: #80808015; }
.coding-editor .cm-activeLineGutter, .coding-editor .cm-editor.cm-focused .cm-selectionBackground { background: var(--primary-soft); }
.coding-editor .cm-cursor { border-left-color: currentColor; }
</style>
