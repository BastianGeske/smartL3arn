<script setup lang="ts">
import { useI18n, type TranslationKey } from '../i18n'
import { computed, onMounted, onScopeDispose, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppBar from '../components/AppBar.vue'
import AppIcon from '../components/AppIcon.vue'
import { useCalendarStore } from '../stores/calendar'
import { isDue } from '../domain/dates'
import { isSmartNeedsPracticeCard } from '../domain/study/smartQueue'
import type { SmartTechniques } from '../domain/types'
import { useLibraryStore } from '../stores/library'
import { useSettingsStore } from '../stores/settings'
import { useSmartStudyStore } from '../stores/smartStudy'
import { useUiStore } from '../stores/ui'
import { getAiBridge } from '../services/ai'
import { Capacitor } from '@capacitor/core'

const { t, formatNumber, locale } = useI18n()

const router = useRouter()
const library = useLibraryStore()
const settings = useSettingsStore()
const smart = useSmartStudyStore()
const calendar = useCalendarStore()
const ui = useUiStore()
const ai = getAiBridge()
const aiStatus = ref<{
  available: boolean
  configured: boolean
  credentialSource: 'environment' | 'bundled' | 'stored' | null
  model?: string
}>({ available: Boolean(ai), configured: false, credentialSource: null })
const aiLoading = ref(Boolean(ai))
const aiMessage = ref<TranslationKey | ''>('')

const selectedDecks = computed(() => settings.smartConfig.deckIds
  .map((id) => library.deckById(id))
  .filter((deck) => Boolean(deck)))
smart.refreshAvailability()
const availabilityTimer = setInterval(smart.refreshAvailability, 1000)
onScopeDispose(() => clearInterval(availabilityTimer))
const canStart = computed(() => smart.availability.count > 0)
const aiUnavailable = computed(() => settings.smartConfig.evaluationMode === 'openrouter'
  && (aiLoading.value || !aiStatus.value.available))
const planHint = computed(() => {
  const { count, hasCore, nextPracticeAt } = smart.availability
  if (count) return t(hasCore ? 'smart.scheduled' : 'smart.practiceRound')
  if (nextPracticeAt) return t('study.availableAfter', { time: new Date(nextPracticeAt).toLocaleString(locale.value) })
  return t('smart.chooseBegin')
})
const deckCounts = computed(() => new Map(library.decks.map(deck => {
  let due = 0
  let practice = 0
  for (const card of deck.cards) {
    if (isDue(card, calendar.today)) due++
    else if (isSmartNeedsPracticeCard(deck, card.id)) practice++
  }
  return [deck.id, { due, practice }]
})))
const selectedDue = computed(() => settings.smartConfig.deckIds.reduce(
  (sum, id) => sum + (deckCounts.value.get(id)?.due || 0), 0,
))

const techniques: {
  key: keyof SmartTechniques
  title: TranslationKey
  icon: string
  description: TranslationKey
}[] = [
  { key: 'typeRecall', title: 'smart.typeRecall', icon: 'keyboard', description: 'smart.typeRecallDescription' },
  { key: 'confidenceCheck', title: 'smart.confidenceCheck', icon: 'gauge', description: 'smart.confidenceDescription' },
  { key: 'whyPrompt', title: 'smart.whyPrompt', icon: 'message-square-text', description: 'smart.whyDescription' },
  { key: 'interleaving', title: 'smart.interleaving', icon: 'shuffle', description: 'smart.interleavingDescription' },
]
const durations: { value: number; label: TranslationKey }[] = [
  { value: 10, label: 'common.minutes' },
  { value: 25, label: 'smart.pomodoro' },
  { value: 0, label: 'common.noLimit' },
]

onMounted(async () => {
  settings.smartConfig.deckIds = settings.smartConfig.deckIds.filter(
    (id) => Boolean(library.deckById(id)),
  )
  if (!ai) return
  try {
    aiStatus.value = await ai.getAiStatus()
    if (Capacitor.getPlatform() === 'ios') {
      settings.initializeIosEvaluationMode(aiStatus.value.available && aiStatus.value.configured)
    }
  } catch {
    if (Capacitor.getPlatform() === 'ios') settings.initializeIosEvaluationMode(false)
    aiStatus.value = { available: false, configured: false, credentialSource: null }
    aiMessage.value = 'ai.unavailable'
  } finally {
    aiLoading.value = false
  }
})

function isSelected(deckId: string): boolean {
  return settings.smartConfig.deckIds.includes(deckId)
}

function toggleDeck(deckId: string, checked: boolean): void {
  if (checked && !isSelected(deckId)) settings.smartConfig.deckIds.push(deckId)
  if (!checked) {
    settings.smartConfig.deckIds = settings.smartConfig.deckIds.filter((id) => id !== deckId)
  }
}

async function start(): Promise<void> {
  smart.refreshAvailability()
  if (!canStart.value || aiUnavailable.value) return
  if (aiLoading.value) settings.setEvaluationMode('local')
  if (settings.smartConfig.evaluationMode === 'openrouter' && !aiStatus.value.configured) {
    aiMessage.value = 'ai.notConfigured'
    await router.push({ path: '/preferences', hash: '#ai-settings' })
    return
  }
  if (await smart.start()) {
    await router.push({ name: 'smart-study' })
  }
}
</script>

<template>
  <div class="app-shell">
    <AppBar active="smart" />
    <main class="workspace smart-workspace">
      <header class="page-heading">
        <div>
          <p class="page-kicker">{{ t('smart.planner') }}</p>
          <h1>{{ t('nav.smart') }}</h1>
          <p class="page-subtitle">
            {{ settings.smartConfig.deckIds.length > 0
              ? t('smart.selectedDecks', { count: settings.smartConfig.deckIds.length })
              : t('smart.selectDecks') }}
          </p>
        </div>
      </header>

      <div class="smart-config-grid">
        <div class="smart-config-main">
        <section class="config-section" aria-labelledby="smart-decks-title">
          <div class="config-heading">
            <div><span class="config-step">1</span><h2 id="smart-decks-title">{{ t('smart.chooseDecks') }}</h2></div>
            <span>{{ t('smart.selectedCount', { count: settings.smartConfig.deckIds.length }) }}</span>
          </div>
          <div class="smart-deck-list">
            <div v-if="!library.decks.length" class="smart-empty">
              <AppIcon name="layers-3" :size="24" />
              <strong>{{ t('smart.noDecks') }}</strong>
              <button class="btn btn-secondary btn-sm" type="button" @click="ui.editDeck()">
                <AppIcon name="plus" :size="15" /><span>{{ t('deck.create') }}</span>
              </button>
            </div>
            <label
              v-for="deck in library.decks"
              v-else
              :key="deck.id"
              class="smart-deck-row"
              :class="{
                'is-selected': isSelected(deck.id),
                'is-disabled': !deck.cards.length,
              }"
            >
              <input
                class="check-input"
                type="checkbox"
                :checked="isSelected(deck.id)"
                :disabled="!deck.cards.length"
                @change="toggleDeck(deck.id, ($event.target as HTMLInputElement).checked)"
              >
              <span class="check-control"><AppIcon name="check" :size="13" /></span>
              <span class="smart-row-body">
                <span class="smart-row-title">{{ deck.name }}</span>
                <span class="smart-row-meta">
                  <span>{{ t('smart.totalCount', { count: deck.cards.length }) }}</span>
                  <span v-if="deckCounts.get(deck.id)?.due" class="is-emphasis">
                    {{ t('library.dueCount', { count: deckCounts.get(deck.id)?.due || 0 }) }}
                  </span>
                  <span v-else>{{ t('library.caughtUp') }}</span>
                  <span v-if="deckCounts.get(deck.id)?.practice">
                    {{ t('smart.practiceCount', { count: deckCounts.get(deck.id)?.practice || 0 }) }}
                  </span>
                </span>
              </span>
            </label>
          </div>
        </section>

        <div class="smart-options">

          <section class="config-section" aria-labelledby="smart-techniques-title">
            <div class="config-heading">
              <div><span class="config-step">2</span><h2 id="smart-techniques-title">{{ t('smart.techniques') }}</h2></div>
            </div>
            <p v-if="settings.smartConfig.deckIds.length < 2">{{ t('smart.mixHint') }}</p>
            <div class="technique-list">
              <label v-for="technique in techniques" :key="technique.key" class="technique-row">
                <span class="technique-icon"><AppIcon :name="technique.icon" :size="17" /></span>
                <span class="technique-copy"><span class="smart-row-title">{{ t(technique.title) }}</span><span class="technique-description">{{ t(technique.description) }}</span></span>
                <input
                  v-model="settings.smartConfig.techniques[technique.key]"
                  class="switch-input"
                  type="checkbox"
                >
                <span class="switch-control" aria-hidden="true" />
              </label>
            </div>
          </section>

          <section class="config-section" aria-labelledby="smart-duration-title">
            <div class="config-heading">
              <div><span class="config-step">3</span><h2 id="smart-duration-title">{{ t('smart.length') }}</h2></div>
            </div>
            <div class="segmented-control" :aria-label="t('smart.length')">
              <button
                v-for="duration in durations"
                :key="duration.value"
                class="segment-button"
                :class="{ 'is-selected': settings.smartConfig.duration === duration.value }"
                type="button"
                :aria-pressed="settings.smartConfig.duration === duration.value"
                @click="settings.smartConfig.duration = duration.value"
              >
                {{ t(duration.label, { count: duration.value }) }}
              </button>
            </div>
          </section>

          <section class="config-section ai-config-section" aria-labelledby="smart-ai-title">
            <div class="config-heading">
              <div><span class="config-step">4</span><h2 id="smart-ai-title">{{ t('ai.evaluation') }}</h2></div>
              <span v-if="aiStatus.configured" class="ai-configured">{{ t('ai.configured') }}</span>
            </div>
            <div class="ai-settings">
              <div class="segmented-control" :aria-label="t('ai.mode')">
                <button
                  class="segment-button"
                  :class="{ 'is-selected': settings.smartConfig.evaluationMode === 'local' }"
                  type="button"
                  :aria-pressed="settings.smartConfig.evaluationMode === 'local'"
                  @click="settings.setEvaluationMode('local')"
                >{{ t('ai.local') }}</button>
                <button
                  class="segment-button"
                  :class="{ 'is-selected': settings.smartConfig.evaluationMode === 'openrouter' }"
                  type="button"
                  :aria-pressed="settings.smartConfig.evaluationMode === 'openrouter'"
                  :disabled="!aiStatus.available"
                  @click="settings.setEvaluationMode('openrouter')"
                >{{ t('ai.openrouter') }}</button>
              </div>
              <p class="ai-privacy-note">{{ t(settings.smartConfig.evaluationMode === 'local' ? 'ai.localSummary' : 'ai.remoteSummary') }}</p>
              <p v-if="settings.smartConfig.evaluationMode === 'openrouter'" class="ai-status-message" role="status">{{ t(aiLoading ? 'common.loading' : (aiStatus.configured ? 'ai.configured' : 'ai.notConfigured')) }}</p>
              <p v-if="aiMessage" class="ai-status-message" role="status">{{ t(aiMessage) }}</p>
              <p v-else-if="!aiStatus.available" class="ai-privacy-note">{{ t('ai.desktopOnly') }}</p>
              <RouterLink class="btn btn-secondary btn-sm" :to="{ path: '/preferences', hash: '#ai-settings' }">{{ t('ai.manage') }}</RouterLink>
            </div>
          </section>
        </div>
        </div>
          <aside class="session-plan" :aria-label="t('smart.plan')">
            <div class="session-plan-heading">
              <span><AppIcon name="sparkles" /></span>
              <div>
                <strong>{{ canStart ? t('smart.ready') : t('smart.plan') }}</strong>
                <span>{{ planHint }}</span>
              </div>
            </div>
            <dl class="session-plan-stats">
              <div><dt>{{ t('common.decks') }}</dt><dd>{{ formatNumber(selectedDecks.length) }}</dd></div>
              <div><dt>{{ t('common.cards') }}</dt><dd>{{ formatNumber(smart.availability.count) }}</dd></div>
              <div><dt>{{ t('common.due') }}</dt><dd>{{ formatNumber(selectedDue) }}</dd></div>
              <div><dt>{{ t('smart.planLength') }}</dt><dd>{{ settings.smartConfig.duration ? t('common.minutes', { count: settings.smartConfig.duration }) : t('common.noLimit') }}</dd></div>
            </dl>
            <button class="btn btn-smart btn-lg" type="button" :disabled="!canStart || aiUnavailable" @click="start">
              <AppIcon name="play" /><span>{{ t('smart.start') }}</span>
            </button>
            <p v-if="!canStart && !smart.availability.nextPracticeAt" class="smart-hint">{{ t('smart.selectHint') }}</p>
          </aside>
      </div>
    </main>
  </div>
</template>
