import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { migrate } from '../apps/api/src/migrations.js';
import { createRepository } from '../apps/api/src/repository.js';
import { createApp } from '../apps/api/src/app.js';

test('pattern details: browsing, captures, placements, conflicts and recovery', { timeout: 60000 }, async t => {
  const connectionString = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL;
  assert.ok(connectionString, 'Configure DATABASE_URL or TEST_DATABASE_URL.');
  const admin = new pg.Pool({ connectionString, connectionTimeoutMillis: 5000 });
  const schema = `dsa_journal_${randomUUID().replaceAll('-', '')}`;
  let pool, server;
  await admin.query(`CREATE SCHEMA "${schema}"`);
  t.after(async () => {
    if (server) await new Promise(resolve => server.close(resolve));
    if (pool) await pool.end();
    try { await admin.query(`DROP SCHEMA "${schema}" CASCADE`); } finally { await admin.end(); }
  });
  pool = new pg.Pool({ connectionString, options: `-c search_path=${schema}`, connectionTimeoutMillis: 5000 });
  await migrate(pool);
  const repository = createRepository(pool);
  server = createApp({ repository }).listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  async function api(path, method = 'GET', body, status = 200) {
    const response = await fetch(base + path, { method, headers: body === undefined ? {} : { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    const result = await response.json();
    assert.equal(response.status, status, JSON.stringify(result));
    return result;
  }

  const runId = randomUUID();
  await api('/imports/legacy', 'POST', {
    runId,
    username: 'alice',
    complete: true,
    problems: [
      { url: 'https://leetcode.com/problems/two-sum/', title: 'Two Sum', difficulty: 'easy', topics: ['Array', 'Hash Table'] },
      { url: 'https://leetcode.com/problems/valid-parentheses/', title: 'Valid Parentheses', difficulty: 'easy', topics: ['String', 'Stack'] },
    ],
  });
  assert.equal((await api('/pattern-problems?status=historical')).total, 2);
  assert.equal((await api('/pattern-problems?status=unpracticed')).total, 2);
  assert.equal((await api('/pattern-problems?q=TWO')).problems[0].external_id, 'two-sum');
  assert.equal((await api('/pattern-problems?q=%25')).total, 0); // literal wildcard characters

  const capture = { requestId: randomUUID(), url: 'https://leetcode.com/problems/capture-fixture/', title: 'Capture fixture', topics: ['Array', 'Hash Table'], selectedTopics: [], assistance: 'hint', attemptedAt: '2025-01-01T12:00:00.000Z', username: 'alice' };
  const captured = (await api('/capture', 'POST', capture, 201)).attempt;
  assert.equal(captured.patternSource, 'inferred');
  assert.deepEqual(captured.patternSlugs, ['arrays-hashing', 'hash-table']);
  assert.equal((await api('/capture', 'POST', capture)).created, false);
  assert.equal((await api('/pattern-problems?pattern=arrays-hashing')).total, 2);
  assert.equal((await api('/pattern-problems?status=practiced')).total, 1);

  await api('/capture', 'POST', { ...capture, url: 'https://leetcode.com/problems/conflicting-fixture/' }, 409);
  assert.equal((await api('/pattern-problems?q=conflicting-fixture')).total, 0);

  const explicit = (await api('/capture', 'POST', { ...capture, requestId: randomUUID(), selectedTopics: ['Array'] }, 201)).attempt;
  assert.equal(explicit.patternSource, 'explicit');

  const noTopics = (await api('/capture', 'POST', { ...capture, requestId: randomUUID(), url: 'https://leetcode.com/problems/no-topics/', topics: [] }, 201)).attempt;
  assert.deepEqual(noTopics.patternSlugs, ['uncategorized']);
  await api('/capture', 'POST', { ...capture, requestId: randomUUID(), selectedTopics: ['Trees'] }, 400);

  await pool.query('UPDATE attempts SET deleted_at=now(), revision=revision+1 WHERE id=$1', [captured.id]);
  assert.deepEqual(await api('/capture/reconcile', 'POST', capture), { status: 'removed', id: captured.id });
  await api('/capture', 'POST', capture, 409);
  assert.equal((await api('/attempts/removed')).attempts.length, 1);
  await api(`/attempts/${captured.id}/restore`, 'POST', { revision: 2 });
  assert.equal((await api('/attempts/removed')).attempts.length, 0);

  // Normal choices are problem-specific; manual placement changes only placement.
  const problem = (await api('/pattern-problems?q=two-sum')).problems[0];
  assert.ok(problem.candidates.some(item => item.unit === 'hashing'));
  assert.equal(problem.candidates.some(item => item.unit === 'binary-search'), false);
  await api('/problems/' + problem.id + '/placement', 'PUT', { unit: 'binary-search' }, 400);
  await api('/problems/' + problem.id + '/placement', 'PUT', { unit: 'binary-search', manual: true });
  const manuallyPlaced = (await api('/pattern-problems?q=two-sum')).problems[0];
  assert.equal(manuallyPlaced.placement.unit, 'binary-search');
  assert.equal(manuallyPlaced.placement.source, 'manual');
  assert.equal(manuallyPlaced.title, problem.title);
  assert.equal(manuallyPlaced.difficulty, problem.difficulty);
  assert.deepEqual(manuallyPlaced.patternSlugs, problem.patternSlugs);

  await api('/problems/' + problem.id + '/placement', 'PUT', { unit: 'made-up', manual: true }, 400);
  await api('/problems/' + problem.id + '/placement', 'PUT', { unit: 'hashing' });
  assert.equal((await api('/pattern-problems?q=two-sum')).problems[0].placement.unit, 'hashing');
  await api('/pattern-problems?status=wrong', 'GET', undefined, 400);
  assert.equal((await api('/pattern-problems?limit=1&offset=1')).problems.length, 1);
  assert.equal((await api('/pattern-problems?offset=100')).total, 4);
});
