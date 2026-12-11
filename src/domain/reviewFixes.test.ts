import { describe, expect, it, vi } from 'vitest'
import { normalizeAppData, recoverAppData } from '../../shared/data-validation.mjs'
import { numericEqual } from '../../shared/tasks.mjs'
import { calcStreak } from './dates'
import { initialResponse, evaluateResponse } from './tasks'
import { createCard, deckToCsv, parseCards, backupJson } from './importExport'
import { importLibraryFile } from '../services/importer'
import type { TaskDefinition, StudySession } from './types'

describe('review corrections', () => {
  it.each(['schon', 'Mutter', 'Bar'])('preserves meaningful diacritics in cloze: %s', (answer) => {
    const expected = { schon: 'schön', Mutter: 'Mütter', Bar: 'Bär' }[answer]!
    const card = createCard('{{x}}', '', { kind: 'cloze', gaps: [{ id:'x', kind:'text', answer:expected }] })
    expect(evaluateResponse(card, { kind:'fields', values:{x:answer} })?.verdict).toBe('incorrect')
  })
  it('starts ordering unsolved even when the shuffle returns the solution', () => {
    const task: TaskDefinition = {kind:'ordering',items:[{id:'a',text:'A'},{id:'b',text:'B'}],correctOrder:['a','b']}
    const random = vi.spyOn(Math,'random').mockReturnValue(0.999)
    try { expect(initialResponse(task)).toEqual({kind:'order',ids:['b','a']}) } finally { random.mockRestore() }
    expect(task.correctOrder).toEqual(['a','b'])
  })
  it('keeps yesterday’s streak until today has passed', () => {
    const sessions = [{date:'2026-12-09'},{date:'2026-12-10'}] as StudySession[]
    expect(calcStreak(sessions,'2026-12-11')).toBe(2)
    expect(calcStreak(sessions,'2026-12-12')).toBe(0)
  })
  it.each(['×','x','*','·'])('accepts scientific multiplication %s', sign => expect(numericEqual(`1,5 ${sign} 10^3`,'1500')).toBe(true))
  it('keeps valid cards when their statistics are damaged and reconstructs task solutions', () => {
    const result = recoverAppData({ decks:[{name:'D',cards:[{id:'x',front:'Q',task:{kind:'true_false',correct:true}}],cardStats:{x:{reviews:'bad'}}}] },'2026-12-11')
    expect(result.recovered).toBe(true)
    expect(result.data.decks[0]?.cards).toHaveLength(1)
    expect(result.data.decks[0]?.cards[0]?.back).toBe('✓')
  })
  it('migrates stored trailing decimals without changing text gaps', () => {
    const data=normalizeAppData({decks:[{name:'D',cards:[{front:'Q',task:{kind:'calculation',answer:{kind:'number',value:'5.'}}},{front:'{{x}}',task:{kind:'cloze',gaps:[{id:'x',kind:'text',answer:'5.'}]}}]}]},'2026-12-11')
    expect(data.decks[0]?.cards.map(c=>c.back)).toEqual(['5','5.'])
  })
  it('round-trips formula protection only for marked app CSV, rejecting extra columns', () => {
    const deck={id:'d',name:'D',cards:[createCard('-5','=value'),createCard("'+x",'+1')]}
    expect(parseCards(deckToCsv(deck))).toEqual(deck.cards.map(({front,back})=>({front,back})))
    expect(parseCards("\"'-5\",answer")[0]?.front).toBe("'-5")
    expect(()=>parseCards('A,B,C')).toThrow(SyntaxError)
  })
  it('round-trips full backups larger than the deck import limit', async () => {
    const cards=Array.from({length:300},(_,i)=>createCard(String(i)+'x'.repeat(20000-4),'y'.repeat(20000)))
    const raw=backupJson({decks:[{id:'d',name:'D',cards}]})
    expect(new Blob([raw]).size).toBeGreaterThan(10*1024*1024)
    const result=await importLibraryFile(new File([raw],'backup.json'))
    expect(result.decks[0]?.cards).toHaveLength(300)
  })
})
