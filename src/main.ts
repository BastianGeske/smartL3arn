import './services/compatibility'
import { createApp } from 'vue'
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
await router.isReady()
app.mount('#app')
void setupStatusBar(settings.dark)
if (import.meta.env.PROD && !Capacitor.isNativePlatform() && !window.smartL3arn && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register(new URL('coding-offline-sw.js', new URL(import.meta.env.BASE_URL, location.href)).href)
    .catch(() => { /* Online study remains available if offline storage is denied. */ })
}
