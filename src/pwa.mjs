import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { deflateSync } from 'node:zlib';

// Draw the site's mountain mark on an opaque background, with room for maskable crops.
function iconPng(size) {
  const polygon = [[0, .90], [.32, .40], [.42, .55], [.61, .08], [1, .90], [.87, .90], [.62, .35], [.43, .90]];
  const inside = (x, y) => {
    let hit = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const [xi, yi] = polygon[i], [xj, yj] = polygon[j];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) hit = !hit;
    }
    return hit;
  };
  const pixels = Buffer.alloc((size * 4 + 1) * size);
  const bg = [24, 55, 75], fg = [145, 221, 239];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let coverage = 0;
    for (const dy of [.25, .75]) for (const dx of [.25, .75]) {
      const u = ((x + dx) / size - .20) / .60;
      const v = ((y + dy) / size - .26) / .46;
      if (inside(u, v)) coverage += .25;
    }
    const offset = y * (size * 4 + 1) + 1 + x * 4;
    for (let c = 0; c < 3; c++) pixels[offset + c] = Math.round(bg[c] + (fg[c] - bg[c]) * coverage);
    pixels[offset + 3] = 255;
  }
  const crc32 = (bytes) => {
    let crc = 0xffffffff;
    for (const byte of bytes) {
      crc ^= byte;
      for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
    return (crc ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const name = Buffer.from(type), length = Buffer.alloc(4), crc = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    crc.writeUInt32BE(crc32(Buffer.concat([name, data])));
    return Buffer.concat([length, name, data, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0); header.writeUInt32BE(size, 4);
  header[8] = 8; header[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', deflateSync(pixels)), chunk('IEND', Buffer.alloc(0))]);
}

export async function buildPwa(out) {
  for (const [file, size] of [['app-icon-192.png', 192], ['app-icon-512.png', 512], ['apple-touch-icon.png', 180]]) {
    await writeFile(new URL(`assets/${file}`, out), iconPng(size));
  }
  const manifest = {
    id: './', name: 'Taliansko 2027 · Lyžovačka', short_name: 'Taliansko 2027',
    lang: 'sk', start_url: './', scope: './', display: 'standalone',
    background_color: '#18374b', theme_color: '#18374b',
    icons: [192, 512].map((size) => ({ src: `assets/app-icon-${size}.png`, sizes: `${size}x${size}`, type: 'image/png', purpose: 'any maskable' })),
  };
  await writeFile(new URL('manifest.webmanifest', out), JSON.stringify(manifest, null, 2));
  const files = [];
  async function collect(dir = '') {
    for (const entry of await readdir(new URL(dir || './', out), { withFileTypes: true })) {
      const path = dir + entry.name;
      if (entry.isDirectory()) await collect(path + '/');
      else if (!path.startsWith('.') && path !== 'sw.js') files.push(path);
    }
  }
  await collect();
  files.sort();
  const hash = createHash('sha256').update(await readFile(new URL(import.meta.url)));
  for (const file of files) hash.update(file).update(await readFile(new URL(file, out)));
  const version = hash.digest('hex').slice(0, 16);
  const worker = `const PREFIX = 'taliansko-pwa:' + self.registration.scope + ':';
const CACHE = PREFIX + '${version}';
const FILES = ${JSON.stringify(files)};
const urls = new Set(FILES.map(path => new URL(path, self.registration.scope).href));
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll([...urls])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith(PREFIX) && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || request.headers.has('Authorization')) return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !url.href.startsWith(self.registration.scope)) return;
  url.search = ''; url.hash = '';
  if (request.mode === 'navigate') {
    if (url.pathname.endsWith('/')) url.pathname += 'index.html';
    if (!urls.has(url.href)) return;
    event.respondWith(fetch(request).catch(async () => (await caches.match(url.href, { cacheName: CACHE })) || Response.error()));
  } else if (urls.has(url.href)) {
    event.respondWith(caches.match(url.href, { cacheName: CACHE }).then(cached => cached || fetch(request)));
  }
});
`;
  await writeFile(new URL('sw.js', out), worker);
}
