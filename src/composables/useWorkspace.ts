import { onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'
import { emptyWorkspace, workspaceKey, type WorkspaceContext, type WorkspaceDocument } from '../domain/workspace/types'
import { loadWorkspace, saveWorkspace } from '../services/storage/workspaceStorage'

// Shared queue also orders writes from unmounting and mounting views. Failed writes
// remain recoverable in memory for the rest of this app run.
const unsaved = new Map<string, WorkspaceDocument>()
let writes: Promise<void> = Promise.resolve()
export function useWorkspace(context: Readonly<Ref<WorkspaceContext>>) {
  const document = ref<WorkspaceDocument>(emptyWorkspace(context.value))
  const ready = ref(false), error = ref(false), saving = ref(false)
  let timer: ReturnType<typeof setTimeout> | undefined, generation = 0, dirty = false
  function flush(): Promise<void> {
    clearTimeout(timer)
    if (!dirty) return writes
    dirty = false
    const snapshot = JSON.parse(JSON.stringify(document.value)) as WorkspaceDocument
    const key = workspaceKey(snapshot.context), serial = generation
    unsaved.set(key, snapshot); saving.value = true
    writes = writes.then(async () => {
      try {
        await saveWorkspace(snapshot)
        if (unsaved.get(key) === snapshot) unsaved.delete(key)
        if (serial === generation) error.value = false
      } catch { if (serial === generation) { error.value = true; dirty = true } }
      finally { if (serial === generation) saving.value = false }
    })
    return writes
  }
  watch(document, () => {
    if (!ready.value) return
    dirty = true
    clearTimeout(timer); timer = setTimeout(() => { void flush() }, 250)
  }, { deep: true, flush: 'sync' })
  async function load() {
    const previous = flush(), serial = ++generation, current = { ...context.value }
    ready.value = false; error.value = false; dirty = false
    document.value = emptyWorkspace(current)
    await previous
    try {
      const cached = unsaved.get(workspaceKey(current))
      const saved = cached?.context.attempt === current.attempt ? cached : await loadWorkspace(current)
      if (serial === generation) { document.value = saved; ready.value = true }
    } catch { if (serial === generation) error.value = true }
    if (serial === generation) saving.value = false
  }
  function retry(): Promise<void> { return ready.value ? flush() : load() }
  watch(() => JSON.stringify(context.value), load, { immediate: true, flush: 'sync' })
  const hide = () => { void flush() }
  const visibility = () => { if (globalThis.document.visibilityState === 'hidden') hide() }
  onMounted(() => { window.addEventListener('pagehide', hide); globalThis.document.addEventListener('visibilitychange', visibility) })
  onBeforeUnmount(() => { void flush(); generation++; window.removeEventListener('pagehide', hide); globalThis.document.removeEventListener('visibilitychange', visibility) })
  return { document, ready, error, saving, flush, retry }
}
