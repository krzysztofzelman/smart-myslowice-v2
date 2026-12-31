import assert from 'node:assert/strict';

const vite = 'http://localhost:5173';
const api = 'http://127.0.0.1:5274';

async function request(url, status = 200, options = {}) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30000), ...options });
  console.log(response.status, url);
  assert.equal(response.status, status);
  return response;
}

function assertKestrel(response, label) {
  assert.equal(response.headers.get('server'), 'Kestrel', `${label}: expected Kestrel`);
  assert.equal(response.headers.get('x-powered-by'), null, `${label}: unexpected Express header`);
}

// Vite dev server modules.
for (const path of ['/@vite/client', '/@vite/env', '/src/main.tsx']) {
  const response = await request(vite + path, 200, { headers: { Accept: 'text/javascript' } });
  assert.match(response.headers.get('content-type'), /javascript/i);
  const source = await response.text();
  assert.ok(source.trim().length > 0);
  if (path === '/@vite/client') assert.match(source, /createHotContext/);
}

assert.equal(await (await request(api + '/health')).text(), 'Healthy');

const aedApi = await request(api + '/api/aed');
assertKestrel(aedApi, 'api/aed');
const aedBytes = await aedApi.bytes();
const aedText = new TextDecoder('utf-8', { fatal: true }).decode(aedBytes);
assert.equal(JSON.parse(aedText).length, 14);
assert.ok(aedText.includes('Urząd Miasta Mysłowice'));

for (const url of [vite + '/api/aed', vite + '/api/aed/?map=1']) {
  const response = await request(url);
  assertKestrel(response, url);
  assert.deepEqual(await response.bytes(), aedBytes);
}
console.log(`AED: 14 locations, ${aedBytes.length} identical UTF-8 bytes`);

for (const [path, status] of Object.entries({
  'toilets': 200,
  'eco': 200,
  'weather': 200,
  'air': 200,
  'air-history': 400,
  'water-level': 200,
})) {
  const response = await request(`${vite}/api/${path}`, status);
  assertKestrel(response, `/api/${path}`);
  await response.json();
}

const airResponse = await request(api + '/api/air');
assertKestrel(airResponse, 'api/air');
const sensors = await airResponse.json();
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

for (const url of [api + '/api/air', vite + '/api/air']) {
  const response = await request(url);
  assertKestrel(response, url);
  const body = await response.json();
  assert.ok(Array.isArray(body));
}

for (const url of [api + '/api/air-history', vite + '/api/air-history']) {
  const response = await request(url, 400);
  assertKestrel(response, url);
  const body = await response.json();
  assert.ok(typeof body.error === 'string');
  assert.ok(body.error.length > 0);
}
const invalidHistoryResponse = await request(
  vite + '/api/air-history?installationId=abc', 400);
assertKestrel(invalidHistoryResponse, 'air-history invalid');
await invalidHistoryResponse.json();

const historyResponse = await fetch(
  vite + '/api/air-history?installationId=1',
  { signal: AbortSignal.timeout(30000) },
);
console.log(historyResponse.status, vite + '/api/air-history?installationId=1');
assertKestrel(historyResponse, 'air-history id=1');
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

for (const url of [api + '/api/water-level', vite + '/api/water-level']) {
  const response = await request(url);
  assertKestrel(response, url);
  const stations = await response.json();
  assert.ok(Array.isArray(stations));
}
const analysisResponse = await request(
  vite + '/api/water-level/analysis?previousLevel=100&currentLevel=120&warningLevel=110&alarmLevel=150');
assertKestrel(analysisResponse, 'water-level/analysis');
await analysisResponse.json();
