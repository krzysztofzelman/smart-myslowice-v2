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

const expressAirResponse = await request(express + '/api/air');
const expressAir = await expressAirResponse.json();
assert.ok(Array.isArray(expressAir));
const expressGios = expressAir.filter((sensor) => sensor.source === 'gios');

for (const url of [api + '/api/air', vite + '/api/air']) {
  const response = await request(url);
  assert.equal(response.headers.get('server'), 'Kestrel');
  const sensors = await response.json();
  assert.ok(Array.isArray(sensors));
  for (const sensor of sensors) {
    for (const field of [
      'id', 'name', 'address', 'city', 'pm25', 'pm10',
      'quality', 'updatedAt', 'source',
    ]) {
      assert.ok(Object.hasOwn(sensor, field), `missing field ${field}`);
    }
    assert.equal(typeof sensor.id, 'string');
    assert.ok(['gios', 'airly'].includes(sensor.source));
    assert.ok(['good', 'moderate', 'poor', 'unknown'].includes(sensor.quality));
  }
  const giosIds = sensors
    .filter((sensor) => sensor.source === 'gios')
    .map((sensor) => sensor.id)
    .sort();
  const expressIds = expressGios.map((sensor) => String(sensor.id)).sort();
  assert.deepEqual(giosIds, expressIds);
}
console.log(`Air: ${expressGios.length} GIOŚ stations matched Express`);

for (const url of [api + '/api/air-history', vite + '/api/air-history']) {
  const response = await request(url, 400);
  assert.equal(response.headers.get('server'), 'Kestrel');
  const body = await response.json();
  assert.ok(typeof body.error === 'string');
  assert.ok(body.error.length > 0);
}
const invalidHistoryResponse = await request(
  vite + '/api/air-history?installationId=abc', 400);
assert.equal(invalidHistoryResponse.headers.get('server'), 'Kestrel');
await invalidHistoryResponse.json();

const historyResponse = await fetch(
  vite + '/api/air-history?installationId=1',
  { signal: AbortSignal.timeout(30000) },
);
console.log(historyResponse.status, vite + '/api/air-history?installationId=1');
assert.equal(historyResponse.headers.get('server'), 'Kestrel');
assert.ok([200, 502, 503].includes(historyResponse.status));
const historyBody = await historyResponse.json();
if (historyResponse.status === 200) {
  assert.ok(Array.isArray(historyBody));
  for (const point of historyBody) {
    assert.equal(typeof point, 'object');
    assert.ok(Object.hasOwn(point, 'time'));
    assert.ok(Object.hasOwn(point, 'pm25'));
    assert.ok(Object.hasOwn(point, 'pm10'));
  }
} else {
  assert.ok(typeof historyBody.error === 'string');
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
