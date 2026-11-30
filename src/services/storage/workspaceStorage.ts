import { emptyWorkspace, workspaceKey, type WorkspaceContext, type WorkspaceDocument } from '../../domain/workspace/types'
const DATABASE = 'smartL3arn-workspaces'
let ownerFactory: IDBFactory | undefined
let owners: Set<string> | undefined
function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1)
    request.onupgradeneeded = () => request.result.createObjectStore('documents')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}
async function transact<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction('documents', mode), request = action(tx.objectStore('documents'))
      tx.oncomplete = () => resolve(request.result)
      tx.onabort = () => reject(tx.error)
      tx.onerror = () => reject(tx.error)
    })
  } finally { db.close() }
}
export async function loadWorkspace(context: WorkspaceContext): Promise<WorkspaceDocument> {
  const saved = await transact<WorkspaceDocument | undefined>('readonly', store => store.get(workspaceKey(context)))
  return saved?.context.attempt === context.attempt ? saved : emptyWorkspace(context)
}
export async function saveWorkspace(document: WorkspaceDocument): Promise<void> {
  if (ownerFactory === indexedDB && owners && !owners.has(document.context.owner)) return
  await transact('readwrite', store => store.put(document, workspaceKey(document.context)))
}
export async function pruneWorkspaces(validOwners: Set<string>): Promise<void> {
  ownerFactory = indexedDB; owners = new Set(validOwners)
  const db = await open()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('documents', 'readwrite'), request = tx.objectStore('documents').openCursor()
      request.onsuccess = () => { const cursor = request.result; if (!cursor) return; if (!validOwners.has((cursor.value as WorkspaceDocument).context.owner)) cursor.delete(); cursor.continue() }
      tx.oncomplete = () => resolve(); tx.onabort = () => reject(tx.error); tx.onerror = () => reject(tx.error)
    })
  } finally { db.close() }
}
