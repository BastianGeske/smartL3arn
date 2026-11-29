import { gunzipSync } from 'node:zlib'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
// Extract regular JCL files only. Archive links, absolute paths and traversal
// are never followed. This avoids installing the old JVM npm build toolchain.
export async function extractJavaRuntime(archive, destination) {
  const tar = gunzipSync(archive, { maxOutputLength: 256 * 1024 * 1024 })
  for (let offset = 0; offset + 512 <= tar.length;) {
    const header = tar.subarray(offset, offset + 512)
    const name = header.subarray(0, 100).toString().replace(/\0.*$/, '')
    if (!name) break
    const size = parseInt(header.subarray(124, 136).toString().replace(/\0.*$/, '').trim(), 8) || 0
    const type = header[156]
    const clean = name.replace(/^\.\//, '')
    if ((type === 0 || type === 48) && clean.startsWith('java_home/') && !clean.split('/').some(part => part === '..')) {
      const target = path.join(destination, clean)
      await mkdir(path.dirname(target), { recursive: true })
      await writeFile(target, tar.subarray(offset + 512, offset + 512 + size))
    }
    offset += 512 + Math.ceil(size / 512) * 512
  }
}
