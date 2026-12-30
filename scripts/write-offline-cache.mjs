import { readdir, readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import path from 'node:path'
const root = path.resolve('web-dist')
const files = (await readdir(root, { recursive: true, withFileTypes: true })).filter(entry => entry.isFile() && entry.name !== 'coding-offline-sw.js')
  .map(entry => path.relative(root, path.join(entry.parentPath ?? entry.path, entry.name)).split(path.sep).join('/'))
const hash = createHash('sha256')
for (const file of files.sort()) hash.update(file).update(await readFile(path.join(root, file)))
await writeFile(path.join(root, 'coding-offline-sw.js'), `// Public app/runtime assets only; native keys are outside this directory.
const NAME = 'smartl3arn-offline-${hash.digest('hex').slice(0, 16)}';
const FILES = ${JSON.stringify(files)};
self.addEventListener('install', event => event.waitUntil((async () => {
  const cache = await caches.open(NAME);
  // Sequential caching bounds download/memory pressure on mobile devices.
  for (const file of FILES) await cache.add(new Request(new URL(file, self.registration.scope), { cache: 'reload' }));
})()));
self.addEventListener('message', event => { if (event.data === 'activate-update') self.skipWaiting(); });
self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const key of await caches.keys()) if (key.startsWith('smartl3arn-offline-') && key !== NAME) await caches.delete(key);
  await self.clients.claim();
})()));
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const relative = event.request.url.slice(self.registration.scope.length).split(/[?#]/)[0];
  if (!event.request.url.startsWith(self.registration.scope) || !FILES.includes(relative || 'index.html')) return;
  event.respondWith((async () => {
    const cache = await caches.open(NAME);
    return await cache.match(new URL(relative || 'index.html', self.registration.scope)) || fetch(event.request);
  })());
});
`)
console.log('Offline app cache generated (' + files.length + ' assets).')
