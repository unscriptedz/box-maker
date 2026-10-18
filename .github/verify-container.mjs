import assert from 'node:assert/strict';

// This check deliberately targets the running Compose service. It does not
// substitute a development server or synthesize the container's responses.
const origin = 'http://127.0.0.1:8080';
const wasmAsset = process.env.CONTAINER_WASM_ASSET;
assert.match(wasmAsset ?? '', /^\/assets\/[^/]+\.wasm$/, 'Pass the actual bundled WASM asset path');

async function response(path, status = 200) {
  const result = await fetch(new URL(path, origin));
  assert.equal(result.status, status, `${path}: HTTP status`);
  assert.equal(result.headers.get('x-content-type-options'), 'nosniff', `${path}: MIME protection`);
  assert.equal(result.headers.get('x-frame-options'), 'DENY', `${path}: frame protection`);
  const csp = result.headers.get('content-security-policy') ?? '';
  assert.ok(csp.includes("script-src 'self' 'wasm-unsafe-eval'"), `${path}: local script/WASM CSP`);
  assert.ok(csp.includes("worker-src 'self' blob:"), `${path}: worker CSP`);
  assert.ok(csp.includes("connect-src 'self'"), `${path}: local connection CSP`);
  return result;
}

const index = await response('/');
assert.match(index.headers.get('content-type') ?? '', /^text\/html\b/);
assert.equal(index.headers.get('cache-control'), 'no-cache');
const html = await index.text();
const scripts = [...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)].map((match) => match[1]);
assert.ok(scripts.length > 0, 'The deployed HTML must reference the built application');
for (const script of scripts) {
  const asset = await response(new URL(script, `${origin}/`).pathname);
  assert.match(asset.headers.get('content-type') ?? '', /(?:java|ecma)script/);
  assert.equal(asset.headers.get('cache-control'), 'public, max-age=31536000, immutable');
  await asset.arrayBuffer();
}

const wasm = await response(wasmAsset);
assert.equal(wasm.headers.get('content-type'), 'application/wasm');
assert.equal(wasm.headers.get('cache-control'), 'public, max-age=31536000, immutable');
assert.deepEqual([...new Uint8Array(await wasm.arrayBuffer()).subarray(0, 4)], [0, 97, 115, 109], 'Real WASM bytes');

const worker = await response('/sw.js');
assert.match(worker.headers.get('content-type') ?? '', /(?:java|ecma)script/);
assert.equal(worker.headers.get('cache-control'), 'no-cache');
assert.ok((await worker.text()).includes(wasmAsset.slice(1)), 'The actual WASM asset is precached');

for (const missing of ['/assets/does-not-exist.js', '/assets/does-not-exist.wasm']) {
  const result = await response(missing, 404);
  // A missing hash must never become a cached copy of the SPA document.
  assert.ok(!(await result.text()).includes('<div id="root">'), `${missing}: must not return the application shell`);
}

console.log('Compose HTTP checks passed: built scripts, WASM bytes/MIME, CSP, cache policy and asset 404s.');
