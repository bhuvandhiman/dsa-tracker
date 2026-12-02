import assert from 'node:assert/strict';
import { test } from 'node:test';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { createApp } from '../apps/api/src/app.js';
import { DomainError } from '../apps/api/src/domain.js';

async function serverFor(t, repository) {
  const server = createApp({ repository }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  return `http://127.0.0.1:${server.address().port}/api`;
}
const post = (url, body) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
test('invalid input is rejected before any repository write', async (t) => {
  let writes = 0;
  const base = await serverFor(t, { capture() { writes++; } });
  const response = await post(`${base}/capture`, { assistance: 'independent' });
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /LeetCode/);
  assert.equal(writes, 0);
});
test('capture returns 201 on create and 200 on safe retry', async (t) => {
  let call = 0;
  const base = await serverFor(t, { async capture(input) { return { created: call++ === 0, attempt: { id: input.attempt.requestId } }; } });
  const input = { requestId: randomUUID(), url: 'https://leetcode.com/problems/two-sum/', title: 'Two Sum', topics: ['Array', 'Hash Table'], selectedTopics: ['Hash Table'], classification: { mode: 'topics' }, assistance: 'hint', attemptedAt: '2025-01-01T00:00:00.000Z' };
  const created = await post(`${base}/capture`, input);
  assert.equal(created.status, 201);
  assert.equal((await created.json()).attempt.id, input.requestId);
  const retry = await post(`${base}/capture`, input);
  assert.equal(retry.status, 200);
  assert.equal((await retry.json()).created, false);
});
test('library filtering forwards bounded pagination and prevents stale browser caching', async (t) => {
  let calls = 0;
  const base = await serverFor(t, {
    async library(filters) {
      calls++;
      assert.deepEqual(filters, { limit: 25, offset: 25, q: 'Two Sum', pattern: '', category: 'hashing', status: 'all', difficulty: '', dates: 'all', sort: 'newest' });
      return { total: 0, problems: [] };
    },
  });
  const response = await fetch(`${base}/pattern-problems?limit=25&offset=25&q=Two%20Sum&category=hashing`);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await response.json(), { total: 0, problems: [] });
  assert.equal((await fetch(`${base}/pattern-problems?limit=101`)).status, 400);
  assert.equal(calls, 1);
});
test('domain conflicts and missing resources retain their HTTP status', async (t) => {
  for (const status of [404, 409]) {
    const base = await serverFor(t, { async readiness() { throw new DomainError(status, 'Clear domain error.'); } });
    const response = await fetch(`${base}/ready`);
    assert.equal(response.status, status);
    assert.equal((await response.json()).error, 'Clear domain error.');
  }
});
test('database setup and connection errors give actionable 503 responses', async (t) => {
  for (const code of ['42P01', 'ECONNREFUSED', '28P01', '3D000']) {
    const base = await serverFor(t, { async readiness() { throw Object.assign(new Error('private connection details'), { code }); } });
    const response = await fetch(`${base}/ready`);
    assert.equal(response.status, 503);
    const body = await response.json();
    assert.match(body.error, /Database/);
    assert.doesNotMatch(body.error, /private/);
  }
});
test('goal routes validate input and expose the saved configuration', async (t) => {
  let saved = null;
  const base = await serverFor(t, {
    async goal() { return saved || { configured: false, targets: [300, 500, 1000] }; },
    async setGoal(input) { saved = { configured: true, ...input }; return saved; },
  });
  assert.equal((await fetch(`${base}/goal`)).status, 200);
  const response = await fetch(`${base}/goal`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ profile: 'interview', target: 500 }),
  });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { configured: true, profile: 'interview', target: 500 });
  assert.equal((await fetch(`${base}/goal`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ profile: 'balanced', target: 500 }),
  })).status, 400);
});
test('manual placement catalog is complete without dashboard reads or queue writes', async (t) => {
  const base = await serverFor(t, { retention() { throw new Error('Must not calculate the queue'); } });
  const response = await fetch(`${base}/patterns/placements`);
  assert.equal(response.status, 200);
  const { units } = await response.json();
  const { retentionUnits } = await import('../apps/api/src/pattern-catalog.js');
  assert.deepEqual(units, retentionUnits);
  assert.equal(new Set(units.map(unit => unit.slug)).size, units.length);
});
