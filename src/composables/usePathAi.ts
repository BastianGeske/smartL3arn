import { computed, onBeforeUnmount, ref, watch, type Ref } from 'vue'
import { explanationTask, type Progress, type SavedPath } from '../../shared/learning-paths.mjs'
import { codeFingerprint, codeValidated, validateCodeRubric } from '../domain/pathCode'
import { gradeWritten, position } from '../domain/learningPath'
import { AI_TEXT_LIMIT } from '../domain/tasks'
import { getAiBridge } from '../services/ai'
import { useLibraryStore } from '../stores/library'
import { useI18n } from '../i18n'
interface Context {
  row: Readonly<Ref<SavedPath | undefined>>; key: Readonly<Ref<string>>; token: Readonly<Ref<string>>; questionKey: Readonly<Ref<string>>
  prose: Ref<string>; saving: Ref<boolean>; explanationOpen: Ref<boolean>; notice: Ref<string>
  flushDraft: () => Promise<void>; switchMode: (mode: Progress['mode']) => Promise<unknown> | undefined; report: (error: unknown) => void
}
export function usePathAi({ row, key, token, questionKey, prose, saving, explanationOpen, notice, flushDraft, switchMode, report }: Context) {
  const library = useLibraryStore(), { t, locale } = useI18n()
  const pos = computed(() => row.value && position(row.value)), p = computed(() => row.value?.progress)
  const waiting = ref(false)
  let request = 0
  function cancel() { request++; waiting.value = false }
  watch(token, cancel, { flush: 'sync' })
  onBeforeUnmount(cancel)
  const aiReadiness = ref<'checking' | 'ready' | 'unavailable'>('unavailable')
  const aiModel = ref('')
  const validationBusy = ref(false)
  const codePracticeOnly = computed(() => !!pos.value?.activity && (!!pos.value.activity.written?.practiceOnly || !!p.value?.practiceOnly.includes(pos.value.activity.id)))
  const validCode = computed(() => !!p.value && !!pos.value?.activity?.written && codeValidated(p.value, pos.value.activity.id, pos.value.activity.written, aiModel.value))
  const writtenReady = computed(() => aiReadiness.value === 'ready')
  watch(questionKey, async (_, _previous, onCleanup) => {
    const ai = getAiBridge()
    aiReadiness.value = 'unavailable'
    aiModel.value = ''
    if (!pos.value?.activity?.written || !ai?.evaluateCriteria) return
    let active = true
    onCleanup(() => { active = false })
    aiReadiness.value = 'checking'
    try {
      const status = await ai.getAiStatus()
      if (active) { aiReadiness.value = status.available && status.configured ? 'ready' : 'unavailable'; aiModel.value = status.model ?? '' }
    } catch {
      if (active) aiReadiness.value = 'unavailable'
    }
  }, { immediate: true, flush: 'sync' })
  async function writtenCheck() {
    const active = row.value, written = pos.value?.activity?.written, evaluate = getAiBridge()?.evaluateCriteria
    if (!active || !written || !writtenReady.value || !prose.value.trim() || prose.value.length > AI_TEXT_LIMIT
      || explanationOpen.value || waiting.value || saving.value || active.progress.mode !== 'written' || active.progress.outcome !== 'open') return
    const submitted = prose.value, expected = token.value, path = key.value, serial = ++request
    waiting.value = true
    notice.value = ''
    try {
      await flushDraft()
      if (request !== serial) return
      if (!evaluate) throw new Error()
      const status = await getAiBridge()!.getAiStatus()
      if (request !== serial) return
      aiModel.value = status.model ?? ''
      if (written.input === 'code' && !codePracticeOnly.value && !codeValidated(row.value!.progress, pos.value!.activity!.id, written, aiModel.value)) {
        notice.value = t('path.code.validationRequired'); return
      }
      const result = await evaluate({ deckName: active.content.title, question: written.question, language: locale.value,
        referenceAnswer: written.reference, userAnswer: submitted, answerFormat: written.input ?? 'text', codeLanguage: written.language, criteria: written.criteria.map(({id, description}) => ({id, description})) })
      if (request !== serial) return
      if (!result.ok || !result.result) throw new Error()
      if (written.input === 'code' && (await getAiBridge()!.getAiStatus()).model !== aiModel.value) {
        if (request === serial) { aiModel.value = ''; notice.value = t('path.code.validationRequired') }; return
      }
      const criteria = result.result.criteria
      await library.updatePath(path, current => {
        if (request !== serial) return current.progress
        const next = gradeWritten(current, expected, submitted, criteria, aiModel.value)
        if (next === current.progress) return current.progress
        return next
      })
    } catch {
      if (request !== serial || library.transactionBusy || token.value !== expected) return
      if (library.persistenceIssue) { notice.value = library.saveError || t('path.saveFailed'); return }
      await switchMode('local')
      if (key.value === path && !library.persistenceIssue) notice.value = t(pos.value?.activity && explanationTask(pos.value.activity.task) ? 'path.aiFallbackSelf' : 'path.aiFallback')
    } finally { if (request === serial) waiting.value = false }
  }
  async function validateCode() {
    const current = row.value, activity = pos.value?.activity, bridge = getAiBridge()
    if (!current || !activity?.written || !bridge?.evaluateCriteria || validationBusy.value || saving.value || waiting.value) return
    validationBusy.value = true
    const serial = ++request, expected = token.value, path = key.value
    const active = () => serial === request && expected === token.value && path === key.value
    try {
      await flushDraft()
      const status = await bridge.getAiStatus()
      if (!active()) return
      aiModel.value = status.model ?? ''
      if (!status.available || !status.configured || !aiModel.value) throw new Error(t('path.aiUnavailable'))
      const model = aiModel.value
      const valid = await validateCodeRubric(bridge.evaluateCriteria, activity.written, current.content.title, locale.value, active)
      const latest = await bridge.getAiStatus()
      if (!active() || latest.model !== model) return
      await library.updatePath(path, row => {
        if (!active()) return row.progress
        const codeValidations = (row.progress.codeValidations ?? []).filter(v => v.activityId !== activity.id)
        return valid ? { ...row.progress, codeValidations: [...codeValidations, { activityId: activity.id, model, fingerprint: codeFingerprint(activity.written!) }] }
          : { ...row.progress, codeValidations, practiceOnly: [...new Set([...row.progress.practiceOnly, activity.id])] }
      })
      notice.value = t(valid ? 'path.code.validated' : 'path.unreliable')
    } catch (error) { if (active()) report(error) }
    finally { validationBusy.value = false }
  }
  return { waiting, aiReadiness, writtenReady, validCode, validationBusy, codePracticeOnly, writtenCheck, validateCode, cancel }
}
