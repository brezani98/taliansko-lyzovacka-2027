import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

test('PWA works under a GitHub Pages project path', async () => {
  execFileSync(process.execPath, ['src/build.mjs']);
  const dist = new URL('../dist/', import.meta.url);
  const manifest = JSON.parse(await readFile(new URL('manifest.webmanifest', dist), 'utf8'));
  const scope = 'https://example.github.io/trip/';
  assert.equal(new URL(manifest.start_url, scope).href, scope);
  assert.equal(new URL(manifest.scope, scope).href, scope);
  assert.equal(manifest.display, 'standalone');
  for (const icon of manifest.icons) {
    const png = await readFile(new URL(icon.src, dist));
    const [width, height] = icon.sizes.split('x').map(Number);
    assert.equal(png.readUInt32BE(16), width);
    assert.equal(png.readUInt32BE(20), height);
  }
  const page = await readFile(new URL('pocasie/index.html', dist), 'utf8');
  assert.match(page, /rel="manifest" href="\.\.\/manifest\.webmanifest"/);
  assert.match(page, /rel="apple-touch-icon"/);

  const handlers = {};
  const cached = new Map();
  const cache = { addAll: async (urls) => { for (const url of urls) cached.set(url, 'cached'); } };
  const self = {
    registration: { scope }, location: { origin: new URL(scope).origin },
    addEventListener: (name, handler) => { handlers[name] = handler; },
    skipWaiting: async () => {}, clients: { claim: async () => {} },
  };
  const caches = { open: async () => cache, match: async (url) => cached.get(url) };
  const fetch = async () => { throw new Error('offline'); };
  runInNewContext(await readFile(new URL('sw.js', dist), 'utf8'), { self, caches, URL, fetch });
  let install;
  handlers.install({ waitUntil: (promise) => { install = promise; } });
  await install;
  let response;
  handlers.fetch({
    request: { method: 'GET', headers: new Headers(), mode: 'navigate', url: scope + 'pocasie/' },
    respondWith: (promise) => { response = promise; },
  });
  assert.equal(await response, 'cached');
  for (const request of [
    { method: 'GET', headers: new Headers(), url: scope + 'api/me' },
    { method: 'GET', headers: new Headers({ Authorization: 'Bearer test' }), url: scope + 'index.html' },
    { method: 'POST', headers: new Headers(), url: scope + 'api/locations' },
  ]) {
    let intercepted = false;
    handlers.fetch({ request, respondWith: () => { intercepted = true; } });
    assert.equal(intercepted, false);
  }
});
