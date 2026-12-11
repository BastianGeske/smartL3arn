import { buildEvaluationRequest } from '../shared/ai-request.mjs'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
export async function writeAiTemplates(directory) {
  const templates = {}
  for (const language of ['de', 'en', 'auto']) for (const evaluationScope of ['answer', 'working', 'answer_and_working', 'criteria']) {
    templates[`${language}:${evaluationScope}`] = buildEvaluationRequest({ deckName: '', question: 'Q', referenceAnswer: 'R', userAnswer: 'A', referenceWorking: '', userWorking: 'W', language, evaluationScope, criteria: [{ id: 'criterion', description: 'Criterion' }] }, 'openrouter/free').body
  }
  await mkdir(directory, { recursive: true })
  await writeFile(path.join(directory, 'ai-request-templates.json'), JSON.stringify(templates))
}
