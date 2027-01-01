import assert from 'node:assert/strict';
import { test } from 'node:test';

import { goalLines } from '@/lib/goal-lines';

test('goal lines: one per line, blanks and pasted list marks dropped', () => {
  assert.deepEqual(goalLines('* sre interview prep\n\n- start aws saa\n  • run 10km  \n-'), ['sre interview prep', 'start aws saa', 'run 10km']);
  assert.deepEqual(goalLines('-5kg by june\nngủ sớm'), ['-5kg by june', 'ngủ sớm']);
  assert.deepEqual(goalLines(' \n'), []);
});
