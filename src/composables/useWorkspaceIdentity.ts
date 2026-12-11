import { computed, ref, type Ref } from 'vue'
import type { WorkspaceContext } from '../domain/workspace/types'
// Separate from progress.attempt: displaying help and resuming a topic change that
// token, but must not discard a running worksheet.
const versions = ref<Record<string, number>>({})
try {
  const saved = JSON.parse(localStorage.getItem('workspace.attempts') ?? '{}')
  if (saved && typeof saved === 'object' && !Array.isArray(saved)) versions.value = Object.fromEntries(
    Object.entries(saved).filter(([, value]) => Number.isSafeInteger(value) && Number(value) >= 0),
  ) as Record<string, number>
} catch { /* Fresh local workspace. */ }
export function useWorkspaceIdentity(identity: Readonly<Ref<{ owner: string; task: string }>>) {
  const context = computed<WorkspaceContext>(() => {
    const value = identity.value, key = JSON.stringify([value.owner, value.task])
    return { ...value, attempt: String(versions.value[key] ?? 0) }
  })
  function retire(previous = context.value) {
    const key = JSON.stringify([previous.owner, previous.task])
    versions.value = { ...versions.value, [key]: (versions.value[key] ?? 0) + 1 }
    try { localStorage.setItem('workspace.attempts', JSON.stringify(versions.value)) } catch { /* Current app run remains consistent. */ }
  }
  return { context, retire }
}
