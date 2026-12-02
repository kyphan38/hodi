import assert from 'node:assert/strict';
import { test } from 'node:test';

import { isRunning, pendingMark } from '../functions/src/job-state.ts';

const NOW = 1_800_000_000_000;

test('a pending mark blocks a second run until it expires', () => {
  const mark = pendingMark('r1', NOW, 60_000);
  assert.equal(isRunning(mark, NOW + 59_999), true);
  assert.equal(isRunning(mark, NOW + 60_000), false);
});

test('done, error and missing marks never block', () => {
  assert.equal(isRunning(undefined, NOW), false);
  assert.equal(isRunning({ ...pendingMark('r1', NOW, 60_000), status: 'done' }, NOW), false);
  assert.equal(isRunning({ ...pendingMark('r1', NOW, 60_000), status: 'error' }, NOW), false);
});
