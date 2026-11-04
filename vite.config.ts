import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

// Every emitted asset (including lazy chunks, worker and WASM) is available offline.
// Content-derived cache names ensure an application update never mixes releases.
function offlineBundle(): Plugin {
  const publicAssets = ['favicon.svg', 'manifest.webmanifest', 'licenses/helvetiker.txt', 'licenses/archivo-black.txt', 'licenses/sniglet.txt', 'licenses/lilita-one.txt', 'licenses/titan-one.txt', 'licenses/bowlby-one.txt'];
  return {
    name: 'formbox-offline',
    apply: 'build',
    generateBundle: { order: 'post', handler(_, bundle) {
      const files = Object.keys(bundle).sort();
      const digest = createHash('sha256');
      for (const file of files) {
        const entry = bundle[file];
        digest.update(file);
        digest.update(entry.type === 'chunk' ? entry.code : entry.source);
      }
      for (const file of publicAssets) {
        digest.update(file);
        digest.update(readFileSync(new URL(`./public/${file}`, import.meta.url)));
      }
      const cache = `formbox-${digest.digest('hex').slice(0, 16)}`;
      const assets = [...files.map((file) => `./${file}`), './', ...publicAssets.map((file) => `./${file}`)];
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: `
const PREFIX = 'formbox:' + self.registration.scope + ':';
const CACHE = PREFIX + ${JSON.stringify(cache)};
const ASSETS = ${JSON.stringify(assets)};
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith(PREFIX) && key !== CACHE).map(key => caches.delete(key))
  )).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== self.location.origin) return;
  event.respondWith(caches.open(CACHE).then(async cache => {
    // Static files are identical regardless of the Origin request header.
    // Dev/preview servers can emit Vary: Origin for module and style requests.
    const hit = await cache.match(event.request, {ignoreSearch: true, ignoreVary: true});
    if (hit) return hit;
    try { return await fetch(event.request); }
    catch (error) {
      if (event.request.mode === 'navigate') return (await cache.match('./')) || Response.error();
      return Response.error();
    }
  }));
});
` });
    } },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), offlineBundle()],
  clearScreen: false,
  server: { host: '127.0.0.1', port: 1420, strictPort: true },
  preview: {
    host: '127.0.0.1', port: 4173, strictPort: true,
    // Exercise local WASM and workers under the deployment's CSP in browser QA.
    headers: {
      'Content-Security-Policy': "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'none'",
    },
  },
  worker: { format: 'es' },
  build: {
    target: 'es2022',
    assetsInlineLimit: 0,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/node_modules/three/')) return 'three';
          if (id.includes('/node_modules/react/') || id.includes('/node_modules/react-dom/') || id.includes('/node_modules/scheduler/')) return 'react';
        },
      },
    },
  },
});
