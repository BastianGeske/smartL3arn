'use strict'
const { app, BrowserWindow, ipcMain } = require('electron')
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict')
const { pathToFileURL } = require('node:url')
const { configureWindowSecurity } = require('../electron/security.cjs')
const root = path.resolve(__dirname, '..'), output = path.join(root, 'design-evidence/coding')
app.disableHardwareAcceleration()
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'smartl3arn-coding-ui-')))
let fixture
ipcMain.handle('db:load', () => structuredClone(fixture))
ipcMain.handle('db:save', async (_event, data) => { const { normalizeAppData } = await import('../shared/data-validation.mjs'); fixture = normalizeAppData(data, '2026-11-29') })
ipcMain.handle('ai:status', () => ({ available: false, configured: false, credentialSource: null }))
const pause = ms => new Promise(resolve => setTimeout(resolve, ms))
async function main() {
  await app.whenReady(); fs.mkdirSync(output, { recursive: true })
  const { normalizePath, freshProgress } = await import('../shared/learning-paths.mjs')
  const content = normalizePath(JSON.parse(fs.readFileSync(path.join(root, 'docs/coding-basics.example.json'), 'utf8')))
  // Correct starter files make the smoke checks deterministic; the example
  // shipped to learners contains editable, incomplete solutions instead.
  for (const goal of content.chapters[0].objectives) for (const activity of [goal.practice, ...goal.checks, ...goal.reviewChecks]) {
    const name = Object.keys(activity.coding.files).find(name => name !== 'index.html' || goal.id === 'html')
    activity.coding.files[name] = activity.solution
  }
  const errors = [], win = new BrowserWindow({ show: false, width: 1280, height: 900, webPreferences: {
    preload: path.join(root, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false,
  } })
  configureWindowSecurity(win, pathToFileURL(path.join(root, 'web-dist/index.html')).href)
  win.webContents.on('console-message', event => { if (event.level === 'error' && !/Assertion failed: IsRegularFileNode/.test(event.message)) errors.push(event.message) })
  const run = code => win.webContents.executeJavaScript(code)
  async function until(condition, timeout = 35000) {
    const end = Date.now() + timeout
    while (Date.now() < end) { if (await condition()) return; await pause(60) }
    throw new Error('UI condition timed out: ' + (await run('document.body.innerText')).slice(-1800) + '\n' + errors.join('\n'))
  }
  async function load(row, route) {
    await win.loadURL('about:blank')
    fixture = { decks: [], learningPaths: [row] }
    await win.loadFile(path.join(root, 'web-dist/index.html'), { hash: route })
    await until(() => run('!!document.querySelector(".coding-activity")'))
    await until(() => run('!!document.querySelector(".cm-content")'))
  }
  try {
    for (const goal of process.argv.includes('--behavior-only') ? [] : content.chapters[0].objectives) {
      const row = { content, progress: { ...freshProgress(), activeObjectiveId: goal.id, phase: 'practice', draft: { kind: 'text', value: '' } } }
      await load(row, '/learn/coding-basics@1')
      await run('document.querySelector(".coding-activity .btn-primary").click()')
      await until(() => Promise.resolve(fixture.learningPaths[0].progress.attempts?.some(a => a.result.code?.passed)))
      for (const [name, width] of [['desktop', 1280], ['phone', 390]]) {
        win.setContentSize(width, 900); await pause(80)
        assert.equal(await run('document.documentElement.scrollWidth > innerWidth + 1'), false, goal.id + ' overflow')
        fs.writeFileSync(path.join(output, goal.id + '-' + name + '.png'), (await win.webContents.capturePage()).toPNG())
        await run('document.body.classList.add("dark")')
        await pause(200) // Let the existing 150ms theme transitions settle.
        fs.writeFileSync(path.join(output, goal.id + '-' + name + '-dark.png'), (await win.webContents.capturePage()).toPNG())
        await run('document.body.classList.remove("dark")')
        await pause(200)
      }
      console.log(goal.id + ': production editor, local tests, persisted evidence OK')
      win.setContentSize(1280, 900)
    }
    // Delayed review and voluntary practice use the same component and runner.
    const goal = content.chapters[0].objectives.find(g => g.id === 'javascript')
    await load({ content, progress: { ...freshProgress(), activeObjectiveId: goal.id, phase: 'practice', draft: { kind: 'text', value: '' } } }, '/learn/coding-basics@1')
    await run('document.querySelector(".cm-content").focus()')
    win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'A', modifiers: [process.platform === 'darwin' ? 'meta' : 'control'] })
    win.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'A', modifiers: [process.platform === 'darwin' ? 'meta' : 'control'] })
    await pause(50)
    await win.webContents.insertText('console.log(Number(readline()) + 1); // saved draft')
    await until(() => Promise.resolve(fixture.learningPaths[0].progress.codingDrafts?.some(d => d.files['main.js']?.trimEnd() === 'console.log(Number(readline()) + 1); // saved draft')))
    const editedSource = fixture.learningPaths[0].progress.codingDrafts.find(d => d.files['main.js']).files['main.js']
    await new Promise(resolve => { win.webContents.once('did-finish-load', resolve); win.reload() })
    await until(() => run('!!document.querySelector(".cm-content")?.textContent.includes("// saved draft")'))
    assert.equal(fixture.learningPaths[0].progress.codingDrafts.find(d => d.files['main.js']).files['main.js'], editedSource)
    await run('document.querySelector(".coding-activity .btn-quiet").click()')
    await until(() => Promise.resolve(fixture.learningPaths[0].progress.codingDrafts?.some(d => d.assisted)))
    await run('document.querySelector(".coding-activity .btn-primary").click()')
    await until(() => Promise.resolve(fixture.learningPaths[0].progress.attempts?.some(a => a.result.code?.passed && a.result.assisted)))
    await run('Array.from(document.querySelectorAll(".coding-activity button")).find(el => el.textContent.trim() === "Neuer Versuch").click()')
    await until(() => Promise.resolve(fixture.learningPaths[0].progress.outcome === 'open'))
    await run('document.querySelector(".coding-activity .btn-primary").click()')
    await until(() => Promise.resolve(fixture.learningPaths[0].progress.attempts?.some(a => a.result.code?.passed && !a.result.assisted)))
    assert.equal(fixture.learningPaths[0].progress.attempts.length, 2)
    console.log('Code draft recovery and a new independent attempt after assistance OK')
    const passed = content.chapters[0].objectives.map(g => g.id)
    const row = { content, progress: { ...freshProgress(), passed, reviews: passed.map(id => ({ objectiveId: id, dueDate: id === goal.id ? '2026-01-02' : '2999-01-01', learnedOn: '2026-01-01', exposureKnown: true, seen: [] })) } }
    await load(row, '/learn/coding-basics@1?review=1')
    await run('document.querySelector(".coding-activity .btn-primary").click()')
    await until(() => Promise.resolve(fixture.learningPaths[0].progress.attempts?.some(a => a.phase === 'review' && a.result.code?.passed)))
    await win.loadFile(path.join(root, 'web-dist/index.html'), { hash: '/learn/coding-basics@1' })
    await until(() => run('!!document.querySelector("[data-objective=javascript]")'))
    await run('document.querySelector("[data-objective=javascript]").click()')
    await until(() => run('!!document.querySelector(".path-practice-options")'))
    await run('document.querySelector(".path-practice-options").open = true; document.querySelector(".path-practice-options button").click()')
    await until(() => run('!!document.querySelector(".path-repeat .coding-activity")'))
    await run('document.querySelector(".coding-activity .btn-primary").click()')
    await until(() => Promise.resolve(fixture.learningPaths[0].progress.attempts?.some(a => a.phase === 'practice' && a.result.code?.passed)))
    assert.deepEqual(errors, [])
    console.log('Delayed review and voluntary coding practice OK; captures: ' + output)
  } finally { win.destroy() }
}
main().then(() => app.exit(0), error => { console.error(error); app.exit(1) })
