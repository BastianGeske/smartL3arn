import { expect, it } from 'vitest'
// Node uses the same QuickJS engine and limits as the browser worker; supply
// the local wasm bytes rather than fetching a Vite asset URL.
import { getQuickJS } from 'quickjs-emscripten'
it('the guest cannot access browser, Node or network capabilities', async () => {
  const engine = await getQuickJS(), context = engine.newContext()
  const result = context.evalCode('[typeof window, typeof process, typeof fetch, typeof indexedDB].join(",")')
  if (result.error) throw new Error('Guest initialization failed')
  expect(context.dump(result.value)).toBe('undefined,undefined,undefined,undefined')
  result.value.dispose(); context.dispose()
})
