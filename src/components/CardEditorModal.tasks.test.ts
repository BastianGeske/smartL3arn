import { BrowserStorage } from '../services/storage/browserStorage'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createPinia, disposePinia, setActivePinia } from 'pinia'
import { mount, flushPromises, type VueWrapper } from '@vue/test-utils'
import CardEditorModal from './CardEditorModal.vue'
import TaskConfigEditor from './TaskConfigEditor.vue'
import TaskResponse from './TaskResponse.vue'
import { useLibraryStore } from '../stores/library'
import { useUiStore } from '../stores/ui'

let pinia: ReturnType<typeof createPinia>, wrapper: VueWrapper
beforeEach(async () => {
  localStorage.clear(); delete window.smartL3arn
  pinia = createPinia(); setActivePinia(pinia)
  const deck = await useLibraryStore().createDeck('Tasks')
  wrapper = mount(CardEditorModal)
  useUiStore().editCard(deck.id)
  await flushPromises()
})
afterEach(() => { wrapper.unmount(); disposePinia(pinia); document.body.classList.remove('modal-open') })
it('synchronizes ordering preview IDs without resetting the learner order', async () => {
  await wrapper.get('#task-type').setValue('ordering')
  const preview = () => wrapper.findComponent(TaskResponse)
  const ids = () => {
    const response = preview().props('modelValue')
    if (response.kind !== 'order') throw new Error('Expected ordering response')
    return [...response.ids]
  }
  const taskIds = () => {
    const task = wrapper.findComponent(TaskConfigEditor).props('modelValue')
    if (task.kind !== 'ordering') throw new Error('Expected ordering task')
    return task.items.map(item => item.id)
  }
  await preview().findAll('li')[0]!.findAll('button')[1]!.trigger('click')
  const original = ids()
  await wrapper.findAll('.task-config .task-edit-row input')[0]!.setValue('A')
  await wrapper.findAll('.task-config .task-edit-row input')[1]!.setValue('B')
  expect(ids()).toEqual(original)
  await wrapper.get('.task-config > button').trigger('click')
  const added = taskIds().find(id => !original.includes(id))!
  expect(ids()).toEqual([...original, added])
  await wrapper.findAll('.task-config .task-edit-row input')[2]!.setValue('C')
  expect(preview().findAll('li')).toHaveLength(3)
  expect(preview().text()).toContain('C')
  // Changing the solution order must not reorder the learner's preview answer.
  await wrapper.findAll('.task-config .task-edit-row')[0]!.findAll('button')[1]!.trigger('click')
  expect(ids()).toEqual([...original, added])
  const removed = taskIds()[0]!
  await wrapper.findAll('.task-config .task-edit-row')[0]!.get('.btn-quiet').trigger('click')
  expect(ids()).toEqual([...original, added].filter(id => id !== removed))
  expect([...ids()].sort()).toEqual([...taskIds()].sort())
  expect(preview().findAll('li')).toHaveLength(2)
  expect(preview().findAll('li').every(row => row.text().trim())).toBe(true)
})
it('creates a structured numeric card and regenerates the readable solution on editing', async () => {
  await wrapper.get('#task-type').setValue('calculation')
  await wrapper.get('#modal-front').setValue('Berechne 2 + 2.')
  await wrapper.get('.task-config input').setValue('4')
  await wrapper.get('.modal-footer .btn-primary').trigger('click')
  await flushPromises()
  await vi.waitFor(() => expect(useUiStore().cardEditor).toBeNull())
  const library = useLibraryStore(), deck = library.decks[0]!, card = deck.cards[0]!
  expect(card.task).toMatchObject({ kind: 'calculation', answer: { kind: 'number', value: '4' } })
  expect(card.back).toBe('4')
  card.stability = 10
  useUiStore().editCard(deck.id, card.id); await flushPromises()
  await wrapper.get('.task-config input').setValue('5')
  await wrapper.get('.modal-footer .btn-primary').trigger('click'); await flushPromises()
  await vi.waitFor(() => expect(useUiStore().cardEditor).toBeNull())
  expect(card.back).toBe('5')
  expect(card.stability).toBe(10)
  expect((await new BrowserStorage().load()).decks[0].cards[0].task).toMatchObject({ kind: 'calculation', answer: { value: '5' } })
})
it('rejects a choice card without a marked correct option and preserves the draft', async () => {
  await wrapper.get('#task-type').setValue('single_choice')
  await wrapper.get('#modal-front').setValue('Hauptstadt?')
  await wrapper.findAll('.task-config input.input')[0]!.setValue('Berlin')
  await wrapper.findAll('.task-config input.input')[1]!.setValue('Paris')
  await wrapper.get('.modal-footer .btn-primary').trigger('click'); await flushPromises()
  expect(wrapper.find('[role="alert"]').exists()).toBe(true)
  expect(useLibraryStore().decks[0]!.cards).toHaveLength(0)
  await wrapper.findAll('.task-config input[type="radio"]')[0]!.setValue(true)
  await wrapper.get('.modal-footer .btn-primary').trigger('click'); await flushPromises()
  await vi.waitFor(() => expect(useUiStore().cardEditor).toBeNull())
  const card = useLibraryStore().decks[0]!.cards[0]!
  expect(card.back).toBe('Berlin')
  expect(card.task?.kind).toBe('single_choice')
})
it('preserves spaces and newlines while writing explanations and alternative gap answers', async () => {
  await wrapper.get('#task-type').setValue('true_false')
  await wrapper.get('#task-explanation').setValue('Eine Erklärung ')
  expect((wrapper.get('#task-explanation').element as HTMLTextAreaElement).value).toBe('Eine Erklärung ')
  await wrapper.get('#task-type').setValue('cloze')
  await wrapper.get('#modal-front').setValue('{{gap1}}')
  await wrapper.get('.task-gap-config > input').setValue('Berlin')
  await wrapper.get('.task-gap-config textarea').setValue('BERLIN\n')
  expect((wrapper.get('.task-gap-config textarea').element as HTMLTextAreaElement).value).toBe('BERLIN\n')
  await wrapper.get('.modal-footer .btn-primary').trigger('click'); await flushPromises()
  await vi.waitFor(() => expect(useUiStore().cardEditor).toBeNull())
  expect(useLibraryStore().decks[0]!.cards[0]!.task).toMatchObject({ kind: 'cloze', gaps: [{ alternatives: ['BERLIN'] }] })
})

it('provides a sign control for quantity reference values', async () => {
  await wrapper.get('#task-type').setValue('calculation')
  await wrapper.get('#task-answer-format').setValue('quantity')
  const row = wrapper.get('.task-config .task-edit-row')
  await row.get('.task-number-input input').setValue('5')
  await row.get('.task-number-input button').trigger('click')
  expect((row.get('input').element as HTMLInputElement).value).toBe('-5')
  await row.findAll('input')[1]!.setValue('°C')
  await wrapper.get('#modal-front').setValue('Temperature?')
  await wrapper.get('.modal-footer .btn-primary').trigger('click'); await flushPromises()
  await vi.waitFor(() => expect(useUiStore().cardEditor).toBeNull())
  expect(useLibraryStore().decks[0]!.cards[0]!.task).toMatchObject({ answer: { pairs: [{ value: '-5', unit: '°C' }] } })
})
it('identifies oversized serialized reference working before saving', async () => {
  await wrapper.get('#task-type').setValue('calculation')
  await wrapper.get('#modal-front').setValue('Calculate')
  await wrapper.get('.task-config input').setValue('4')
  const config = wrapper.findComponent(TaskConfigEditor)
  config.vm.$emit('update:modelValue', { kind: 'calculation', answer: { kind: 'number', value: '4' }, solutionSteps: [{ kind: 'text', value: 'x'.repeat(4000) }, { kind: 'text', value: 'y' }] })
  await flushPromises()
  await wrapper.get('.modal-footer .btn-primary').trigger('click'); await flushPromises()
  expect(wrapper.find('[role="alert"]').exists()).toBe(true)
  expect(useLibraryStore().decks[0]!.cards).toHaveLength(0)
})

it('updates quality advice and converts a valid multiple choice without losing options or the correct ID', async () => {
  await wrapper.get('#task-type').setValue('multiple_choice')
  await wrapper.get('#modal-front').setValue('Welche Aussage ist richtig?')
  await wrapper.findAll('.task-config input.input')[0]!.setValue('A')
  await wrapper.findAll('.task-config input.input')[1]!.setValue('B')
  await wrapper.findAll('.task-config input[type="checkbox"]')[1]!.setValue(true)
  expect(wrapper.find('[data-quality-code="singleCorrect"]').exists()).toBe(true)
  expect(wrapper.find('[data-quality-code="missingExplanation"]').exists()).toBe(true)
  const task = wrapper.findComponent(TaskConfigEditor).props('modelValue')
  if (task.kind !== 'multiple_choice') throw new Error('Expected choice')
  const before = JSON.parse(JSON.stringify(task))
  await wrapper.get('[data-quality-code="singleCorrect"] button').trigger('click')
  const next = wrapper.findComponent(TaskConfigEditor).props('modelValue')
  expect(next).toEqual({ ...before, kind: 'single_choice' })
  expect(wrapper.find('[data-quality-code="singleCorrect"]').exists()).toBe(false)
  await wrapper.get('#task-explanation').setValue('B ist richtig, A ist falsch.')
  expect(wrapper.find('[data-quality-code="missingExplanation"]').exists()).toBe(false)
  await wrapper.get('.modal-footer .btn-primary').trigger('click'); await flushPromises()
  await vi.waitFor(() => expect(useUiStore().cardEditor).toBeNull())
  expect(useLibraryStore().decks[0]!.cards[0]!.task).toEqual({ ...before, kind: 'single_choice', explanation: 'B ist richtig, A ist falsch.' })
})

it('allows splitting a clean saved matching card with outer whitespace but requires saving real edits', async () => {
  const library = useLibraryStore(), deck = library.decks[0]!
  const card = await library.addCard(deck.id, '  Ordne zu.  ', 'A → 1\nB → 2', { kind: 'matching', pairs: [{ id: 'a', left: 'A', right: '1' }, { id: 'b', left: 'B', right: '2' }] })
  useUiStore().editCard(deck.id, card!.id); await flushPromises()
  expect(wrapper.get('.split-entry button').attributes('disabled')).toBeUndefined()
  await wrapper.get('#modal-front').setValue('Ordne die geänderten Begriffe zu.')
  expect(wrapper.get('.split-entry button').attributes('disabled')).toBeDefined()
})

it('saves a numeric cloze after its tolerance is cleared', async () => {
  await wrapper.get('#task-type').setValue('cloze')
  await wrapper.get('#modal-front').setValue('Wert: {{gap1}}')
  await wrapper.get('.task-gap-config select').setValue('number')
  await wrapper.get('.task-gap-config > input').setValue('1')
  const tolerance = wrapper.get('.task-gap-config input[inputmode="decimal"]')
  await tolerance.setValue('0,1')
  await tolerance.setValue('')
  await wrapper.get('.modal-footer .btn-primary').trigger('click')
  await flushPromises()
  await vi.waitFor(() => expect(useUiStore().cardEditor).toBeNull())
  const task = useLibraryStore().decks[0]!.cards[0]!.task
  expect(task).toMatchObject({ kind: 'cloze', gaps: [{ answer: '1' }] })
  if (task?.kind !== 'cloze') throw Error()
  expect(task.gaps[0]).not.toHaveProperty('tolerance')
})

it('switches numeric rules, saves percentages as ratios and restores the editor', async () => {
  await wrapper.get('#task-type').setValue('calculation')
  await wrapper.get('#modal-front').setValue('Berechne.')
  await wrapper.get('.task-config input').setValue('1/3')
  const mode = wrapper.get('#task-number-mode')
  await mode.setValue('tolerance')
  await wrapper.get('#task-tolerance').setValue('0,05')
  await mode.setValue('decimals')
  expect(wrapper.find('#task-tolerance').exists()).toBe(false)
  expect(wrapper.findComponent(TaskResponse).text()).toMatch(/2 (decimal places|Nachkommastellen)/)
  await mode.setValue('significant')
  expect(wrapper.findComponent(TaskResponse).text()).toMatch(/3 (significant figures|signifikante Stellen)/)
  await mode.setValue('relativeTolerance')
  await wrapper.get('.task-config > label input[inputmode="decimal"]').setValue('0,125')
  await wrapper.get('.modal-footer .btn-primary').trigger('click')
  await flushPromises()
  await vi.waitFor(() => expect(useUiStore().cardEditor).toBeNull())
  const deck = useLibraryStore().decks[0]!, card = deck.cards[0]!
  expect(card.task?.kind === 'calculation' && card.task.answer).toEqual({ kind: 'number', value: '1/3', relativeTolerance: '0.00125' })
  useUiStore().editCard(deck.id, card.id); await flushPromises()
  expect((wrapper.get('#task-number-mode').element as HTMLSelectElement).value).toBe('relativeTolerance')
  expect((wrapper.get('.task-config > label input[inputmode="decimal"]').element as HTMLInputElement).value).toBe('0.125')
})

it('distinguishes automatic tolerance from exact grading for generated numbers', async () => {
  await wrapper.get('#task-type').setValue('calculation')
  await wrapper.get('.task-config .task-details input[type="checkbox"]').setValue(true)
  const mode = wrapper.get('#task-number-mode')
  const config = wrapper.findComponent(TaskConfigEditor)
  expect((mode.element as HTMLSelectElement).value).toBe('automatic')
  await mode.setValue('exact')
  expect(config.props('modelValue')).toMatchObject({ answer: { tolerance: '0' } })
  expect(wrapper.find('#task-tolerance').exists()).toBe(false)
  await mode.setValue('tolerance')
  await wrapper.get('#task-tolerance').setValue('0.01')
  expect(config.props('modelValue')).toMatchObject({ answer: { tolerance: '0.01' } })
  await mode.setValue('automatic')
  expect(config.props('modelValue')).not.toHaveProperty('answer.tolerance')
})
