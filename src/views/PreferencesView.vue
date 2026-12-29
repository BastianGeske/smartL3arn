<script setup lang="ts">
import { nextTick, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { getAiBridge } from '../services/ai'
import AppBar from '../components/AppBar.vue'
import AppIcon from '../components/AppIcon.vue'
import { useI18n, type TranslationKey, type LanguagePreference } from '../i18n'
import { useSettingsStore } from '../stores/settings'
import { useUiStore } from '../stores/ui'

const { t, locale, languagePreference, setLanguage } = useI18n()

const route = useRoute()
const aiHeading = ref<HTMLElement>()
const ai = getAiBridge()
const aiStatus = ref<{
  available: boolean
  configured: boolean
  credentialSource: 'environment' | 'bundled' | 'stored' | null
  model?: string
}>({ available: Boolean(ai), configured: false, credentialSource: null })
const apiKey = ref('')
const aiBusy = ref(false)
const aiTesting = ref(false)
const aiResponseTime = ref<number | null>(null)
const aiLoading = ref(Boolean(ai))
const aiMessage = ref<TranslationKey | ''>('')


const aiFailureMessages: Record<string, TranslationKey> = {
  'not-configured': 'ai.notConfigured',
  auth: 'ai.auth',
  forbidden: 'ai.forbidden',
  credits: 'ai.credits',
  'model-unavailable': 'ai.modelUnavailable',
  'rate-limit': 'ai.rateLimit',
  timeout: 'ai.timeout',
  'secure-storage-unavailable': 'ai.secureStorage',
  unavailable: 'ai.unavailable',
}

onMounted(async () => {
  if (route.hash === '#ai-settings') {
    await nextTick()
    aiHeading.value?.scrollIntoView({ block: 'start' })
    aiHeading.value?.focus({ preventScroll: true })
  }
  if (!ai) return
  try { aiStatus.value = await ai.getAiStatus() }
  catch { aiStatus.value.available = false; aiMessage.value = 'ai.unavailable' }
  finally { aiLoading.value = false }
})

async function testConnection(): Promise<void> {
  if (!ai || aiBusy.value || aiLoading.value || !aiStatus.value.configured) return
  aiBusy.value = true
  aiTesting.value = true
  aiResponseTime.value = null
  aiMessage.value = 'ai.testingConnection'
  const started = performance.now()
  try {
    const result = await ai.testOpenRouterConnection()
    if (result.ok) {
      aiResponseTime.value = Math.round(performance.now() - started)
      aiMessage.value = 'ai.connectionSuccess'
    } else {
      aiMessage.value = aiFailureMessages[result.reason || ''] || 'ai.connectionFailed'
    }
  } catch {
    aiMessage.value = 'ai.unavailable'
  } finally {
    aiTesting.value = false
    aiBusy.value = false
  }
}

async function saveApiKey(): Promise<void> {
  const key = apiKey.value.trim()
  if (!key || !ai || aiBusy.value) return
  aiBusy.value = true
  aiResponseTime.value = null
  aiMessage.value = 'ai.validating'
  try {
    const result = await ai.saveOpenRouterKey(key)
    if (result.ok) {
      apiKey.value = ''
      aiStatus.value = await ai.getAiStatus()
      aiMessage.value = aiStatus.value.credentialSource === 'environment'
        ? 'ai.savedFallback'
        : aiStatus.value.credentialSource === 'bundled' ? 'ai.savedBundledFallback' : 'ai.saved'
    } else {
      aiMessage.value = aiFailureMessages[result.reason || ''] || 'ai.saveFailed'
    }
  } catch { aiMessage.value = 'ai.unavailable' }
  finally { aiBusy.value = false }
}

async function removeApiKey(): Promise<void> {
  if (!ai || aiBusy.value) return
  aiBusy.value = true
  aiResponseTime.value = null
  try {
    const result = await ai.removeOpenRouterKey()
    if (result.ok) {
      aiStatus.value = await ai.getAiStatus()
      if (!aiStatus.value.configured) settings.setEvaluationMode('local')
      aiMessage.value = aiStatus.value.credentialSource === 'environment'
        ? 'ai.removedFallback'
        : aiStatus.value.credentialSource === 'bundled' ? 'ai.removedBundledFallback' : 'ai.removed'
    } else {
      aiMessage.value = 'ai.removeFailed'
    }
  } catch { aiMessage.value = 'ai.unavailable' }
  finally { aiBusy.value = false }
}

async function restoreBuildKey(): Promise<void> {
  if (!ai?.restoreBuildKey || aiBusy.value) return
  aiBusy.value = true
  try {
    const result = await ai.restoreBuildKey()
    if (!result.ok) { aiMessage.value = 'ai.saveFailed'; return }
    aiStatus.value = await ai.getAiStatus()
    aiMessage.value = aiStatus.value.configured ? 'ai.saved' : 'ai.notConfigured'
  } catch { aiMessage.value = 'ai.saveFailed' }
  finally { aiBusy.value = false }
}

const settings = useSettingsStore()
const ui = useUiStore()
function changeLanguage(event: Event): void {
  if (!setLanguage((event.target as HTMLSelectElement).value as LanguagePreference)) ui.showError('notifications.languageFailed')
}
</script>

<template>
  <div class="app-shell">
    <AppBar active="preferences" />
    <main class="workspace preferences-workspace">
      <header class="page-heading">
        <div>
          <p class="page-kicker">{{ t('preferences.kicker') }}</p>
          <h1>{{ t('nav.preferences') }}</h1>
          <p class="page-subtitle">{{ t('preferences.subtitle') }}</p>
        </div>
      </header>
      <section class="config-section preference-section" aria-labelledby="language-heading">
        <div class="preference-icon"><AppIcon name="languages" :size="22" /></div>
        <div class="preference-content">
          <h2 id="language-heading">{{ t('preferences.language') }}</h2>
          <p>{{ t('preferences.languageDescription') }}</p>
          <label class="field-label" for="language-preference">{{ t('preferences.language') }}</label>
          <select id="language-preference" class="select-input" :value="languagePreference" @change="changeLanguage">
            <option value="system">{{ t('preferences.system') }}</option>
            <option value="de" lang="de">{{ t('preferences.german') }}</option>
            <option value="en" lang="en">{{ t('preferences.english') }}</option>
          </select>
          <p class="preference-status" role="status">{{ t('preferences.currentLanguage', { language: t(locale === 'de' ? 'preferences.german' : 'preferences.english') }) }}</p>
          <p class="preference-note">{{ t('preferences.contentNote') }}</p>
        </div>
      </section>
      <section class="config-section preference-section" aria-labelledby="appearance-heading">
        <div class="preference-icon"><AppIcon :name="settings.dark ? 'moon' : 'sun'" :size="22" /></div>
        <div class="preference-content">
          <h2 id="appearance-heading">{{ t('common.appearance') }}</h2>
          <p>{{ t('preferences.appearanceDescription') }}</p>
          <div class="segmented-control appearance-options" role="group" :aria-label="t('common.appearance')">
            <button class="segment-button" :class="{ 'is-selected': !settings.dark }" :aria-pressed="!settings.dark" type="button" @click="settings.dark = false"><AppIcon name="sun" :size="16" />{{ t('common.light') }}</button>
            <button class="segment-button" :class="{ 'is-selected': settings.dark }" :aria-pressed="settings.dark" type="button" @click="settings.dark = true"><AppIcon name="moon" :size="16" />{{ t('common.dark') }}</button>
          </div>
        </div>
      </section>
      <section class="config-section preference-section" aria-labelledby="ai-settings">
        <div class="preference-icon"><AppIcon name="sparkles" :size="22" /></div>
        <div class="preference-content">
          <h2 id="ai-settings" ref="aiHeading" tabindex="-1">{{ t('ai.management') }}</h2>
          <div class="ai-settings">
            <template v-if="aiStatus.available">
              <p class="ai-privacy-note">
                {{ t('ai.privacy') }}
              </p>
              <p class="ai-privacy-note">{{ t('task.aiPrivacy') }}</p>
              <p class="ai-privacy-note">{{ t('task.structuredLocal') }}</p>
              <p v-if="settings.smartConfig.evaluationMode === 'openrouter' && !aiStatus.configured" class="ai-status-message" role="status">{{ t('ai.notConfigured') }}</p>
              <p v-if="aiStatus.configured" class="ai-status-message">
                {{ aiStatus.credentialSource === 'environment'
                  ? t('ai.environmentKey')
                  : aiStatus.credentialSource === 'bundled' ? t('ai.bundledKey') : t('ai.storedKey') }}
              </p>
              <div class="ai-key-actions">
                <button
                  class="btn btn-secondary btn-sm ai-test-connection"
                  type="button"
                  :disabled="aiBusy || aiLoading || !aiStatus.configured"
                  :aria-busy="aiTesting"
                  @click="testConnection"
                >{{ t(aiTesting ? 'ai.testingConnection' : 'ai.testConnection') }}</button>
              </div>
              <p class="ai-privacy-note">{{ t('ai.connectionHint') }}</p>
              <form class="ai-key-form" @submit.prevent="saveApiKey">
                <p v-if="aiStatus.model" class="ai-status-message">{{ t('usage.configured') }} <strong>{{ aiStatus.model }}</strong></p>
                <p v-if="aiStatus.credentialSource === 'bundled'" class="ai-privacy-note">{{ t('ai.privateBuildHint') }}</p>
                <label class="field-label" for="openrouter-key">
                  {{ aiStatus.configured ? t('ai.replaceKey') : t('ai.key') }}
                </label>
                <input
                  id="openrouter-key"
                  v-model="apiKey"
                  class="text-input"
                  type="password"
                  autocomplete="off"
                  :placeholder="t('ai.keyPlaceholder')"
                  :disabled="aiBusy"
                >
                <div class="ai-key-actions">
                  <button class="btn btn-secondary btn-sm" type="submit" :disabled="aiBusy || !apiKey.trim()">
                    {{ aiBusy ? t('common.wait') : t('ai.validateSave') }}
                  </button>
                  <button
                    v-if="aiStatus.configured"
                    class="btn btn-quiet btn-sm"
                    type="button"
                    :disabled="aiBusy"
                    @click="removeApiKey"
                  >{{ t('ai.removeKey') }}</button>
                  <button v-if="ai?.restoreBuildKey && aiStatus.credentialSource !== 'bundled'" class="btn btn-secondary btn-sm" type="button" :disabled="aiBusy" @click="restoreBuildKey">{{ t('ai.restoreBuildKey') }}</button>
                </div>
              </form>
            </template>
            <p v-else-if="!aiMessage" class="ai-privacy-note">{{ t('ai.desktopOnly') }}</p>
            <p v-if="aiMessage" class="ai-status-message" role="status">{{ t(aiMessage, { ms: aiResponseTime ?? 0 }) }}</p>
          </div>
          <RouterLink class="btn btn-secondary" to="/smart">{{ t('ai.backSetup') }}</RouterLink>
        </div>
      </section>
      <section class="config-section preference-section" aria-labelledby="usage-heading">
        <div class="preference-icon"><AppIcon name="gauge" :size="22" /></div>
        <div class="preference-content">
          <h2 id="usage-heading">{{ t('preferences.usage') }}</h2>
          <p>{{ t('preferences.usageDescription') }}</p>
          <RouterLink class="btn btn-secondary" to="/usage">{{ t('nav.usage') }}</RouterLink>
        </div>
      </section>
      <p class="preferences-storage-note"><AppIcon name="check-circle-2" :size="15" />{{ t('preferences.storageNote') }}</p>
    </main>
  </div>
</template>
