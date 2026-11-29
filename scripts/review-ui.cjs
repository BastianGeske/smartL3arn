'use strict'

// Run after build:web. Each check owns a separate temporary Electron profile.
const fs = require('node:fs')
const path = require('node:path')
const { spawn } = require('node:child_process')
const { writeReviewReport } = require('./ui-review-report.cjs')
const root = path.join(__dirname, '..')
const args = process.argv.slice(2)
const allowed = new Set(['--quick', '--full'])
if (args.some(arg => !allowed.has(arg)) || args.includes('--quick') && args.includes('--full')) {
  console.error('Usage: npm run test:ui-review -- [--quick | --full]')
  process.exit(1)
}
const quick = args.includes('--quick'), full = args.includes('--full')
const output = path.join(root, 'design-evidence', 'ui-review', new Date().toISOString().replace(/[:.]/g, '-'))
fs.mkdirSync(output, { recursive: true })
const suites = [
  { id: 'views', script: 'check-design-electron.cjs', env: 'DESIGN_UI_OUTPUT' },
  { id: 'tasks', script: 'check-tasks-electron.cjs', env: 'TASK_UI_OUTPUT' },
  { id: 'paths', script: 'check-learning-path-ui.cjs', env: 'PATH_UI_OUTPUT' },
]
const { profiles: availableProfiles, phones } = require('./ui-review-profiles.cjs')
const selectedProfiles = quick ? availableProfiles.filter(p => ['desktop','iphone-se-2022','pixel-6a'].includes(p.name)) : full ? availableProfiles : availableProfiles.filter(p => ['desktop','wide'].includes(p.name) || phones.includes(p))
const profiles = selectedProfiles.map(p => p.name).join(',')
async function execute(suite) {
  const dir = path.join(output, suite.id)
  fs.mkdirSync(dir, { recursive: true })
  console.log(`UI review: ${suite.id} …`)
  const started = Date.now()
  return new Promise(resolve => {
    const log = fs.createWriteStream(path.join(dir, 'run.log'))
    const child = spawn(require('electron'), [path.join(__dirname, suite.script), ...(quick && suite.id === 'tasks' ? ['--quick'] : [])], {
      cwd: root, env: { ...process.env, [suite.env]: dir, UI_REVIEW_OUTPUT: output, UI_REVIEW_SUITE: suite.id,
        UI_REVIEW_PROFILES: profiles, UI_REVIEW_THEMES: quick ? 'single' : 'both' }, stdio: ['ignore', 'pipe', 'pipe'],
    })
    let timedOut = false, spawnError
    const timeout = setTimeout(() => { timedOut = true; child.kill('SIGTERM') }, 900_000)
    const forceExit = setTimeout(() => child.kill('SIGKILL'), 910_000)
    child.stdout.pipe(log, { end: false }); child.stderr.pipe(log, { end: false })
    child.on('error', error => { spawnError = error.message })
    child.on('close', (code, signal) => {
      clearTimeout(timeout); clearTimeout(forceExit); log.end()
      const result = { id: suite.id, passed: code === 0 && !timedOut && !spawnError, code, signal, timedOut, error: spawnError, durationMs: Date.now() - started }
      console.log(`UI review: ${suite.id} ${result.passed ? 'OK' : 'FAILED'} (${Math.round(result.durationMs / 1000)}s)`)
      resolve(result)
    })
  })
}
async function main() {
  const results = []
  // Keep going after a failed suite, so the other screens are still reviewable.
  for (const suite of suites) results.push(await execute(suite))
  const routes = [...fs.readFileSync(path.join(root, 'src/router.ts'), 'utf8').matchAll(/name:\s*'([^']+)'/g)].map(match => match[1])
  const config = { results, routes, profiles: selectedProfiles, mode: quick ? 'quick' : full ? 'full' : 'standard' }
  let report = writeReviewReport(output, config)
  results.push(await execute({id:'gallery',script:'check-ui-gallery-electron.cjs',env:'GALLERY_UI_OUTPUT'}))
  report = writeReviewReport(output, config)
  console.log(`\n${report.captures.length} screenshots; ${report.issues.length} findings; ${report.missingRoutes.length} missing views; ${report.missingCases.length} missing view/device combinations.`)
  console.log(`Gallery: ${path.join(output, 'index.html')}`)
  console.log(`Report:  ${path.join(output, 'report.json')}`)
  if (!report.passed) process.exitCode = 1
}
main().catch(error => { console.error(error); process.exitCode = 1 })
