import './services/compatibility'
import { createApp, watch } from 'vue'
import { pruneWorkspaces } from './services/storage/workspaceStorage'
import { pathKey } from '../shared/learning-paths.mjs'
import { createPinia } from 'pinia'
import App from './App.vue'
import { router } from './router'
import { useLibraryStore } from './stores/library'
import { useUiStore } from './stores/ui'
import { t } from './i18n'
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

const reportError = () => useUiStore(pinia).showError('common.unexpectedError')
app.config.errorHandler = reportError
window.addEventListener('error', reportError)
window.addEventListener('unhandledrejection', reportError)
try { await library.hydrate() } catch {
  library.ready = true
  library.persistenceIssue = 'load'
  library.saveError = t('common.loadError')
}
watch(() => JSON.stringify([
  ...library.decks.flatMap(deck => deck.cards.map(card => JSON.stringify(['card', deck.id, card.id]))),
  ...(library.data.learningPaths ?? []).map(row => JSON.stringify(['path', pathKey(row.content)])),
]), raw => { if (library.persistenceIssue === 'load' || library.preserveWorkspaces) return; void pruneWorkspaces(new Set(JSON.parse(raw) as string[])).catch(() => { /* Workspaces report their own storage errors. */ }) }, { immediate: true })
try {
  await router.isReady()
  app.mount('#app')
} catch {
  const root = document.getElementById('app')!
  const message = document.createElement('p'), retry = document.createElement('button')
  message.textContent = t('common.unexpectedError'); message.setAttribute('role', 'alert')
  retry.textContent = t('common.reload'); retry.onclick = () => location.reload()
  root.replaceChildren(message, retry)
}
void setupStatusBar(settings.dark)
if (import.meta.env.PROD && !Capacitor.isNativePlatform() && !window.smartL3arn && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register(new URL('coding-offline-sw.js', new URL(import.meta.env.BASE_URL, location.href)).href)
    .then(registration => {
      let accepted = false
      const offer = () => {
        if (registration.waiting && navigator.serviceWorker.controller && window.confirm(t('common.updateAvailable'))) {
          accepted = true; registration.waiting.postMessage('activate-update')
        }
      }
      navigator.serviceWorker.addEventListener('controllerchange', () => { if (accepted) location.reload() })
      registration.addEventListener('updatefound', () => { registration.installing?.addEventListener('statechange', offer) })
      offer()
    })
    .catch(() => { /* Online study remains available if offline storage is denied. */ })
}
