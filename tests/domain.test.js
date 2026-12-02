import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import { problemInput, pageInput, goalInput, libraryInput, captureInput } from '../apps/api/src/domain.js';

const baseCapture = () => ({
  requestId: randomUUID(),
  url: 'https://leetcode.com/problems/two-sum/',
  title: 'Two Sum',
  topics: ['Array', 'Hash Table'],
  selectedTopics: ['Hash Table'],
  classification: { mode: 'topics' },
  assistance: 'independent',
  attemptedAt: '2025-01-02T03:04:05.000Z',
});
test('database-incompatible dates and text fail validation before persistence', () => {
  assert.throws(() => captureInput({ ...baseCapture(), attemptedAt: '0000-01-01T00:00:00.000Z' }), { status: 400 });
  for (const text of ['contains\0null', 'unpaired\ud800']) {
    assert.throws(() => libraryInput({ q: text }), { status: 400 });
    assert.throws(() => captureInput({ ...baseCapture(), topics: [text], selectedTopics: [] }), { status: 400 });
  }
  assert.equal(problemInput({ url: 'https://leetcode.com/problems/two-sum/', title: 'Two Sum 🧠', patternSlugs: ['arrays-hashing'] }).title, 'Two Sum 🧠');
});
test('problem identity removes query strings and problem subpages', () => {
  const value = problemInput({ url: 'https://leetcode.com/problems/two-sum/description/?x=1#example', title: ' Two Sum ', patternSlugs: ['two-pointers', 'arrays-hashing', 'two-pointers'] });
  assert.deepEqual(value, { platform: 'leetcode', externalId: 'two-sum', url: 'https://leetcode.com/problems/two-sum/', title: 'Two Sum', difficulty: null, patternSlugs: ['arrays-hashing', 'two-pointers'] });
});
for (const url of ['https://leetcode.com.evil.test/problems/two-sum/', 'https://user@leetcode.com/problems/two-sum/', 'https://leetcode.com:444/problems/two-sum/', 'http://leetcode.com/problems/two-sum/', 'https://codeforces.com/problemset/problem/1/A', 'not a url']) {
  test(`reject unsupported problem URL: ${url}`, () => assert.throws(() => problemInput({ url, title: 'test' }), /LeetCode/));
}
test('assistance and valid capture fields are required', () => {
  for (const assistance of ['independent', 'hint', 'solution']) assert.equal(captureInput({ ...baseCapture(), assistance }).attempt.assistance, assistance);
  assert.throws(() => captureInput({ ...baseCapture(), assistance: 'unknown' }), /assistance/);
  assert.throws(() => captureInput({ ...baseCapture(), selectedTopics: [] }), /at least one topic/i);
  assert.throws(() => captureInput({ ...baseCapture(), score: 100 }), /unsupported/);
  assert.throws(() => problemInput(null), /JSON object/);
});
for (const attemptedAt of ['2025-02-30T00:00:00.000Z', '2025-01-01', '2025-01-01T00:00:00', '2999-01-01T00:00:00.000Z']) {
  test(`reject invalid or ambiguous attempt date: ${attemptedAt}`, () => assert.throws(() => captureInput({ ...baseCapture(), attemptedAt }), /attemptedAt/));
}
test('pagination is bounded and rejects repeated query parameters', () => {
  assert.deepEqual(pageInput({}), { limit: 50, offset: 0 });
  assert.deepEqual(pageInput({ limit: '10', offset: '20' }), { limit: 10, offset: 20 });
  for (const query of [{ limit: '101' }, { limit: '0' }, { offset: '-1' }, { limit: ['5', '10'] }, { surprise: 'yes' }]) assert.throws(() => pageInput(query));
});
test('goal configuration accepts only supported profiles and target sizes', () => {
  assert.deepEqual(goalInput({ profile: 'interview', target: 500 }), { profile: 'interview', target: 500 });
  assert.deepEqual(goalInput({ profile: 'deep', target: 1000 }), { profile: 'deep', target: 1000 });
  for (const input of [
    { profile: 'balanced', target: 500 },
    { profile: 'interview', target: 400 },
    { profile: 'interview', target: '500' },
  ]) assert.throws(() => goalInput(input), /profile|target/);
});
