import { nextTick, onBeforeUnmount, watch, type Ref, type ComputedRef } from 'vue'

/** Keep keyboard navigation inside the open dialog and restore its trigger. */
let bodyLocks = 0
const dialogs: Ref<HTMLElement | undefined>[] = []
export function useDialogKeyboard(editor: ComputedRef<unknown>, root: Ref<HTMLElement | undefined>) {
  let locked = false
  const unlock = () => { if (locked) { locked = false; bodyLocks--; dialogs.splice(dialogs.indexOf(root), 1); document.body.classList.toggle('modal-open', bodyLocks > 0) } }
  let trigger: HTMLElement | null = null
  const trap = (event: KeyboardEvent) => {
    if (event.key !== 'Tab') return
    const dialog = root.value
    if (!dialog || dialogs[dialogs.length - 1] !== root) return
    const controls = [
      ...Array.from(dialog?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), summary, math-field:not([readonly]), [tabindex="0"]') || []),
      ...document.querySelectorAll<HTMLElement>('.notification-stack button'),
    ].filter(element => {
      if (element.tabIndex < 0 || element.closest('[inert]')) return false
      const closed = element.closest('details:not([open])')
      if (closed && !closed.querySelector('summary')?.contains(element)) return false
      const style = getComputedStyle(element)
      return element.getClientRects().length > 0 && style.visibility !== 'hidden' && style.display !== 'none' && (style.opacity !== '0' || element.matches('.task-match-control > select'))
    })
    controls.sort((left, right) => left.compareDocumentPosition(right) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1)
    const first = controls[0]
    const last = controls[controls.length - 1]
    const inside = controls.includes(document.activeElement as HTMLElement)
    if (event.shiftKey && (document.activeElement === first || !inside)) {
      event.preventDefault(); last?.focus()
    } else if (!event.shiftKey && (document.activeElement === last || !inside)) {
      event.preventDefault(); first?.focus()
    }
  }
  watch(editor, (value) => {
    if (value) {
      if (!locked) { locked = true; bodyLocks++; dialogs.push(root); document.body.classList.add('modal-open') }
      trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null
      document.addEventListener('keydown', trap)
    } else {
      unlock()
      document.removeEventListener('keydown', trap)
      if (trigger?.isConnected) trigger.focus()
      // Saving can remove a resolved import item that originally opened this dialog.
      void nextTick(() => {
        if (editor.value) return
        // The dialog's parent may only remove background inertness during this render.
        if (trigger?.isConnected && trigger !== document.body) trigger.focus()
        else document.getElementById('import-quality-title')?.focus()
      })
    }
  }, { flush: 'sync', immediate: true })
  onBeforeUnmount(() => { unlock(); document.removeEventListener('keydown', trap) })
}
