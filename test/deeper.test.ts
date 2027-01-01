import { test } from 'node:test';
import assert from 'node:assert/strict';

import { buildDeeperPrompt, checkDeeper, DEEPER_MAX_TURNS, parseDeeper } from '../functions/src/deeper.ts';
import { MAX_TURNS, nextThread } from '@/lib/deeper';

const block = (question: string | null, body: string) => ({ time: '21:00', question, body });
const long = 'Họp cả buổi chiều nên rất mệt.';

test('thread: starts, goes on with an offered question, restarts on another topic', () => {
  const one = nextThread([], [], block('A?', long));
  assert.deepEqual(one, [{ question: 'A?', answer: long }]);
  // A short answer is enough inside a thread.
  assert.deepEqual(nextThread(one!, ['B?'], block('B?', 'Ừ.'))?.map((t) => t.question), ['A?', 'B?']);
  assert.deepEqual(nextThread(one!, ['B?'], block('C?', long))?.map((t) => t.question), ['C?']);
  assert.equal(nextThread([], [], block('A?', 'Ừ.')), null);
  assert.equal(nextThread([], [], block('A?', '  ')), null);
});

test('thread: an edited answer cuts the thread there', () => {
  const thread = ['A?', 'B?', 'C?'].map((question) => ({ question, answer: long }));
  const next = nextThread(thread, [], block('B?', 'Khác.'));
  assert.deepEqual(next, [thread[0], { question: 'B?', answer: 'Khác.' }]);
});

test('deeper: app and function agree on the longest thread', () => {
  assert.equal(MAX_TURNS, DEEPER_MAX_TURNS);
});

test('deeper: checks the input', () => {
  const ok = { day: '2027-01-01', thread: [{ question: null, answer: ' x ' }], today: 'p' };
  assert.deepEqual(checkDeeper(ok).thread, [{ question: null, answer: 'x' }]);
  assert.throws(() => checkDeeper({ ...ok, day: 'today' }));
  assert.throws(() => checkDeeper({ ...ok, thread: [] }));
  assert.throws(() => checkDeeper({ ...ok, thread: [{ question: 'A?', answer: '' }] }));
  assert.throws(() => checkDeeper({ ...ok, thread: Array(DEEPER_MAX_TURNS + 1).fill(ok.thread[0]) }));
});

test('deeper: each answer moves the prompt one step down', () => {
  const at = (n: number) =>
    buildDeeperPrompt({ day: '2027-01-01', thread: Array(n).fill({ question: 'A?', answer: 'x' }), today: '' }, '');
  const steps = ['CHECK', 'MOMENT', 'UNDERNEATH', 'MEANING', 'MEANING'];
  steps.forEach((step, i) => assert.ok(at(i + 1).includes(`Step now: ${step}`)));
  // The questions are English like the app's own; the answers may be Vietnamese.
  assert.ok(at(1).includes('Always ask in English'));
});

test('deeper: questions are single lines, no repeats, three at most', () => {
  assert.deepEqual(parseDeeper(JSON.stringify({ questions: ['› A\nb?', 'A b?', '', 'C?', 'D?', 'E?'] })), ['A b?', 'C?', 'D?']);
  assert.deepEqual(parseDeeper('{"questions":[]}'), []);
  assert.throws(() => parseDeeper('{}'));
});
