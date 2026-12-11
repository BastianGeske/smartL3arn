'use strict'
const fs = require('node:fs/promises')
const { checkArtifact } = require('./check-artifacts.cjs')
async function checkRelease() {
  const manifest = await fs.readFile('android/app/src/main/AndroidManifest.xml', 'utf8')
  if (!manifest.includes('android:allowBackup="false"') || !manifest.includes('android:usesCleartextTraffic="false"')) throw new Error('Android manifest is not hardened.')
  const html = await fs.readFile('web-dist/index.html', 'utf8')
  if (/localhost|ws:\/\//.test(html)) throw new Error('Development policy found in production HTML.')
  for (const artifact of process.argv.slice(2)) await checkArtifact(artifact)
  console.log('Release sources verified. Signing and fuse activation are excluded; supply packaged artifact paths to audit packages.')
}
checkRelease().catch(error => { console.error(error.message); process.exitCode = 1 })
