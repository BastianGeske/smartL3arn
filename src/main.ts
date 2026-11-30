import './services/compatibility'
import { createApp, watch } from 'vue'
import { pruneWorkspaces } from './services/storage/workspaceStorage'
import { pathKey } from '../shared/learning-paths.mjs'
import { createPinia } from 'pinia'
import App from './App.vue'
import { router } from './router'
import { useLibraryStore } from './stores/library'
import { useSettingsStore } from './stores/settings'
import { setupStatusBar } from './services/native'
import '../style.css'
import { setupVisualViewport } from './services/viewport'
import { Capacitor } from '@capacitor/core'

const app = createApp(App)
setupVisualViewport()
const pinia = createPinia()
app.use(pinia)
app.use(router)

const library = useLibraryStore(pinia)
const settings = useSettingsStore(pinia)

await library.hydrate()
watch(() => JSON.stringify([
  ...library.decks.flatMap(deck => deck.cards.map(card => JSON.stringify(['card', deck.id, card.id]))),
  ...(library.data.learningPaths ?? []).map(row => JSON.stringify(['path', pathKey(row.content)])),
]), raw => { if (library.persistenceIssue === 'load') return; void pruneWorkspaces(new Set(JSON.parse(raw) as string[])).catch(() => { /* Workspaces report their own storage errors. */ }) }, { immediate: true })
await router.isReady()
app.mount('#app')
void setupStatusBar(settings.dark)
if (import.meta.env.PROD && !Capacitor.isNativePlatform() && !window.smartL3arn && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register(new URL('coding-offline-sw.js', new URL(import.meta.env.BASE_URL, location.href)).href)
    .catch(() => { /* Online study remains available if offline storage is denied. */ })
}
