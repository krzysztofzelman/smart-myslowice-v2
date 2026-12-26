import assert from 'node:assert/strict';

const vite = 'http://localhost:5173';
const api = 'http://127.0.0.1:5274';
const express = `http://localhost:${process.env.API_DEV_PORT || 3001}`;

async function request(url, status = 200, options = {}) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30000), ...options });
  console.log(response.status, url);
  assert.equal(response.status, status);
  return response;
}

// The SPA fallback can return index.html with HTTP 200 for a missing module.
for (const path of ['/@vite/client', '/@vite/env', '/src/main.tsx']) {
  const response = await request(vite + path, 200, { headers: { Accept: 'text/javascript' } });
  assert.match(response.headers.get('content-type'), /javascript/i);
  const source = await response.text();
  assert.ok(source.trim().length > 0);
  if (path === '/@vite/client') assert.match(source, /createHotContext/);
}

assert.equal(await (await request(api + '/health')).text(), 'Healthy');
const legacy = await (await request(express + '/api/aed')).bytes();
const text = new TextDecoder('utf-8', { fatal: true }).decode(legacy);
assert.equal(JSON.parse(text).length, 14);
assert.ok(text.includes('Urząd Miasta Mysłowice'));

for (const url of [api + '/api/aed', vite + '/api/aed', vite + '/api/aed/?map=1']) {
  const response = await request(url);
  assert.equal(response.headers.get('server'), 'Kestrel');
  assert.deepEqual(await response.bytes(), legacy);
}
console.log(`AED: 14 locations, ${legacy.length} identical UTF-8 bytes`);

for (const [path, status] of Object.entries({
  'toilets': 200,
  'eco': 200,
  'air': 200,
  'air-history': 400,
  'air-history?installationId=1': 200,
  'weather': 200,
  'ai-assistant': 405,
  'transit-stops': 410,
  'transit-vehicles': 410,
  'aed-other': 404,
})) {
  const response = await request(`${vite}/api/${path}`, status);
  assert.equal(response.headers.get('x-powered-by'), 'Express');
  if (status !== 404) await response.json();
}

const waterExpressResponse = await request(express + '/api/water-level');
const waterExpress = await waterExpressResponse.json();
for (const url of [api + '/api/water-level', vite + '/api/water-level']) {
  const response = await request(url);
  assert.equal(response.headers.get('server'), 'Kestrel');
  const stations = await response.json();
  assert.ok(Array.isArray(stations));
  assert.deepEqual(
    stations.map((station) => station.id).sort(),
    waterExpress.map((station) => station.id).sort(),
  );
}
await request(vite + '/api/water-level/analysis?previousLevel=100&currentLevel=120&warningLevel=110&alarmLevel=150');

// Exercise POST validation without submitting a query to an external model.
await request(vite + '/api/ai-assistant', 400, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: '{}',
});
