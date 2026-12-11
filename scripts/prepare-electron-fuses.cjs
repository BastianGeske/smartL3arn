'use strict'
// Intentionally not registered as afterPack. Run only on a disposable unsigned package.
const { flipFuses, FuseVersion, FuseV1Options: O, getCurrentFuseWire } = require('@electron/fuses')
const options = { version: FuseVersion.V1, [O.RunAsNode]: false, [O.EnableNodeOptionsEnvironmentVariable]: false,
  [O.EnableNodeCliInspectArguments]: false, [O.EnableEmbeddedAsarIntegrityValidation]: true, [O.OnlyLoadAppFromAsar]: true }
async function prepareFuses(binary) { await flipFuses(binary, options); return getCurrentFuseWire(binary) }
module.exports = { prepareFuses, options }
if (require.main === module) {
  if (!process.argv[2]) { console.error('Usage: prepare-electron-fuses.cjs <disposable Electron executable or app>'); process.exitCode = 1 }
  else prepareFuses(process.argv[2]).then(wire => console.log(wire)).catch(() => { console.error('Could not prepare Electron fuses.'); process.exitCode = 1 })
}
