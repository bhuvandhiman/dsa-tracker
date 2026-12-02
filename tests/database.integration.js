import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { migrate } from '../apps/api/src/migrations.js';
import { createRepository } from '../apps/api/src/repository.js';
import { captureInput, legacyInput } from '../apps/api/src/domain.js';

// Explicit opt-in: this file is not included by the default *.test.js glob.
test('PostgreSQL migrations, relationships, persistence and transaction boundaries', { timeout: 60000 }, async (t) => {
  const connectionString = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL;
  assert.ok(connectionString, 'Set TEST_DATABASE_URL or apps/api/.env DATABASE_URL, then run npm run test:db.');
  const admin = new pg.Pool({ connectionString, connectionTimeoutMillis: 5000 });
  // Only this generated schema is created/dropped. Existing application tables are untouched.
  const schema = `dsa_test_${randomUUID().replaceAll('-', '')}`;
  assert.match(schema, /^dsa_test_[a-f0-9]{32}$/);
  let pool;
  let created = false;
  t.after(async () => {
    if (pool) await pool.end();
    try { if (created) await admin.query(`DROP SCHEMA "${schema}" CASCADE`); }
    finally { await admin.end(); }
  });
  await admin.query(`CREATE SCHEMA "${schema}"`);
  created = true;
  pool = new pg.Pool({ connectionString, options: `-c search_path=${schema}`, connectionTimeoutMillis: 5000, max: 5 });
  assert.deepEqual(await migrate(pool), ['001_domain.sql', '002_attempt_corrections.sql', '003_extension_capture.sql', '004_legacy_imports.sql', '005_retention.sql', '006_practice_strength.sql', '007_goal_coverage.sql', '008_provider_topic_specificity.sql', '009_hash_table_specificity.sql', '010_provider_topic_metadata.sql', '011_queue_snapshot.sql']);
  assert.deepEqual(await migrate(pool), []);
  const repository = createRepository(pool);
  assert.equal((await pool.query('SELECT count(*)::int AS count FROM patterns')).rows[0].count, 44);

  const attempt = captureInput({
    requestId: randomUUID(),
    url: 'https://leetcode.com/problems/two-sum/',
    title: "Two Sum ' quoted",
    topics: ['Array', 'Hash Table'],
    selectedTopics: ['Array'],
    classification: { mode: 'topics' },
    assistance: 'hint',
    attemptedAt: '2025-01-01T12:00:00.000Z',
    username: 'alice',
  });
  const saved = await repository.capture(attempt);
  assert.equal(saved.created, true);
  assert.deepEqual(saved.attempt.patternSlugs, ['arrays-hashing']);
  const id = saved.attempt.problem.id;
  const retried = await Promise.all([repository.capture(attempt), repository.capture(attempt)]);
  assert.ok(retried.every((result) => result.created === false));
  await assert.rejects(repository.capture(captureInput({
    requestId: attempt.attempt.requestId,
    url: 'https://leetcode.com/problems/two-sum/',
    title: "Two Sum ' quoted",
    topics: ['Array', 'Hash Table'],
    selectedTopics: ['Array'],
    classification: { mode: 'topics' },
    assistance: 'solution',
    attemptedAt: '2025-01-01T12:00:00.000Z',
    username: 'alice',
  })), { status: 409 });

  const anotherAttempt = captureInput({
    requestId: randomUUID(),
    url: 'https://leetcode.com/problems/two-sum/',
    title: "Two Sum ' quoted",
    topics: ['Array', 'Hash Table', 'Two Pointers'],
    selectedTopics: ['Array', 'Two Pointers'],
    classification: { mode: 'topics' },
    assistance: 'independent',
    attemptedAt: '2025-01-02T12:00:00.000Z',
    username: 'alice',
  });
  const concurrent = await Promise.all([repository.capture(anotherAttempt), repository.capture(anotherAttempt)]);
  assert.equal(concurrent.filter((result) => result.created).length, 1);
  assert.equal((await pool.query('SELECT count(*)::int AS count FROM attempts WHERE deleted_at IS NULL')).rows[0].count, 2);

  await repository.setPlacement(id, 'binary-search', true);
  const changed = (await repository.library({ limit: 10, offset: 0 })).problems[0];
  assert.equal(changed.placement.unit, 'binary-search');
  // Changing placement cannot rewrite what was practiced previously.
  assert.equal((await pool.query('SELECT practice_unit FROM attempts WHERE id=$1', [attempt.attempt.requestId])).rows[0].practice_unit, 'arrays-hashing-general');

  await repository.importLegacy(legacyInput({
    installationId: randomUUID(),
    username: 'alice',
    complete: true,
    problems: [{ url: 'https://leetcode.com/problems/valid-parentheses/', title: 'Valid Parentheses', difficulty: 'easy', topics: ['String', 'Stack'] }],
  }));
  assert.equal((await pool.query('SELECT count(*)::int AS count FROM problems')).rows[0].count, 2);
  assert.equal((await repository.library({ status: 'historical', limit: 100, offset: 0 })).total, 1);

  // Ordering occurs before pagination, with unknown values last in both directions.
  const sortedIds = [];
  const recordingIds = [];
  for (const [index, difficulty] of ['easy', 'medium', 'hard', null].entries()) {
    const entry = await repository.capture(captureInput({
      requestId: randomUUID(),
      url: `https://leetcode.com/problems/inline-sort-fixture-${index}/`,
      title: `Inline sort fixture ${index}`,
      difficulty,
      topics: ['Array'],
      selectedTopics: ['Array'],
      classification: { mode: 'topics' },
      assistance: 'independent',
      attemptedAt: `2025-0${index + 1}-01T12:00:00.000Z`,
      username: 'alice',
    }));
    sortedIds.push(entry.attempt.problem.id);
    if (index < 3) recordingIds.push(entry.attempt.id);
    else await pool.query('DELETE FROM attempts WHERE id=$1', [entry.attempt.id]);
  }
  for (const sort of ['difficulty-asc', 'oldest-practice', 'difficulty-desc', 'recent-practice']) {
    const expected = sort.endsWith('desc') || sort === 'recent-practice' ? [sortedIds[2], sortedIds[1], sortedIds[0], sortedIds[3]] : sortedIds;
    const options = { q: 'Inline sort fixture', sort, limit: 25, offset: 0 };
    assert.deepEqual((await repository.library(options)).problems.map(row => row.id), expected);
    assert.deepEqual((await repository.library({ ...options, limit: 1, offset: 1 })).problems.map(row => row.id), [expected[1]]);
  }
  await pool.query('UPDATE attempts SET deleted_at=now(), revision=revision+1 WHERE id = ANY($1::uuid[])', [recordingIds]);
  assert.equal((await repository.removedAttempts({ limit: 10, offset: 0 })).length, 3);
  await repository.restoreAttempt(recordingIds[0], 2);
  assert.equal((await repository.removedAttempts({ limit: 10, offset: 0 })).length, 2);

  // Reopening the connection verifies storage is PostgreSQL-backed rather than in memory.
  await pool.end();
  pool = new pg.Pool({ connectionString, options: `-c search_path=${schema}`, connectionTimeoutMillis: 5000 });
  assert.equal((await createRepository(pool).library({ limit: 100, offset: 0 })).total, 6);
  await pool.query("UPDATE schema_migrations SET checksum='changed'");
  await assert.rejects(migrate(pool), /Applied migration changed/);
});
