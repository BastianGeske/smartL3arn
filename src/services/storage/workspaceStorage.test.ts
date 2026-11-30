import { beforeEach, expect, it } from 'vitest'
import { IDBFactory } from 'fake-indexeddb'
import { emptyWorkspace } from '../../domain/workspace/types'
import { loadWorkspace, pruneWorkspaces, saveWorkspace } from './workspaceStorage'
beforeEach(() => { globalThis.indexedDB = new IDBFactory() })
const context = { owner: 'path-1', task: 'task-1', attempt: '0' }
it('restores a running attempt but starts a repeated task empty', async () => {
  const doc = emptyWorkspace(context)
  doc.notes = [{ kind: 'text', value: 'Private note' }]
  doc.strokes = [{ color: 'ink', width: 2, points: [[10, 20], [30, 40]] }]
  doc.history = [{ expression: '2+2', value: 4, mode: 'DEG' }]
  await saveWorkspace(doc)
  expect(await loadWorkspace(context)).toEqual(doc)
  expect(await loadWorkspace({ ...context, attempt: '1' })).toEqual(emptyWorkspace({ ...context, attempt: '1' }))
  expect((await loadWorkspace({ ...context, task: 'task-2' })).notes).toEqual([])
})
it('cleans up owners removed from the library', async () => {
  await saveWorkspace({ ...emptyWorkspace(context), notes: [{ kind: 'text', value: 'delete' }] })
  await pruneWorkspaces(new Set(['another-path']))
  expect((await loadWorkspace(context)).notes).toEqual([])
})
