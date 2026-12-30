import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
const root = new URL('../build/coding-runtime/', import.meta.url)
try {
  const manifest = JSON.parse(await readFile(new URL('manifest.json', root), 'utf8'))
  const pinned = JSON.parse(await readFile(new URL('./coding-runtime-output.sha256.json', import.meta.url), 'utf8'))
  if (JSON.stringify(manifest.assets) !== JSON.stringify(pinned)) throw new Error('Unapproved runtime manifest')
  for (const [name, expected] of Object.entries(manifest.assets)) {
    if (!/^[a-zA-Z0-9._/-]+$/.test(name) || name.split('/').includes('..') || name.startsWith('/')) throw new Error('Invalid runtime filename')
    if (!name.split('/').pop().includes('.')) throw new Error('Runtime file needs an extension for native apps: ' + name)
    const actual = createHash('sha256').update(await readFile(new URL(name, root))).digest('hex')
    if (actual !== expected) throw new Error('Runtime integrity check failed: ' + name)
  }
  const java = JSON.parse(await readFile(new URL('java-files.json', root), 'utf8'))
  if (!java.includes('java_home/lib/rt.jar') || !java.includes('java_home/lib/tools.jar')) throw new Error('Incomplete Java runtime')
  console.log('Offline coding assets verified.')
} catch (error) {
  console.error('Coding assets are missing or changed. Run npm run coding:prepare. ' + error.message)
  process.exitCode = 1
}
