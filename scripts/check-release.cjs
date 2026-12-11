'use strict'
const fs = require('node:fs/promises')
const { checkArtifact } = require('./check-artifacts.cjs')
function assertCapacitorVersion(version, specification, resolved) {
  const pin = resolved.pins?.find(row => row.identity === 'capacitor-swift-pm')
  if (!specification.includes(`exact: "${version}"`) || pin?.state?.version !== version || !/^[a-f0-9]{40}$/.test(pin?.state?.revision ?? '')) {
    throw new Error('iOS Capacitor version differs from npm. Sync iOS and resolve its Swift package lock before releasing.')
  }
}
async function checkRelease() {
  const version = require('@capacitor/ios/package.json').version
  const specification = await fs.readFile('ios/App/CapApp-SPM/Package.swift', 'utf8')
  const resolved = JSON.parse(await fs.readFile('ios/App/App.xcodeproj/project.xcworkspace/xcshareddata/swiftpm/Package.resolved', 'utf8'))
  assertCapacitorVersion(version, specification, resolved)
  const manifest = await fs.readFile('android/app/src/main/AndroidManifest.xml', 'utf8')
  if (!manifest.includes('android:allowBackup="false"') || !manifest.includes('android:usesCleartextTraffic="false"')) throw new Error('Android manifest is not hardened.')
  const html = await fs.readFile('web-dist/index.html', 'utf8')
  if (/localhost|ws:\/\//.test(html)) throw new Error('Development policy found in production HTML.')
  for (const artifact of process.argv.slice(2)) await checkArtifact(artifact)
  console.log('Release sources verified. Signing and fuse activation are excluded; supply packaged artifact paths to audit packages.')
}
module.exports = { assertCapacitorVersion }
if (require.main === module) checkRelease().catch(error => { console.error(error.message); process.exitCode = 1 })
