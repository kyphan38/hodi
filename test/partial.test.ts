import assert from 'node:assert/strict';
import { test } from 'node:test';

import { partialSink } from '../functions/src/partial.ts';

function setup(gapMs = 800) {
  let t = 0;
  const writes: string[] = [];
  const sink = partialSink(
    async (text) => {
      writes.push(text);
    },
    gapMs,
    () => t,
  );
  return { sink, writes, tick: (ms: number) => (t += ms) };
}

test('writes the first text at once, then at most once per gap', async () => {
  const { sink, writes, tick } = setup();
  sink.push('a');
  await sink.flush();
  sink.push('ab');
  tick(100);
  sink.push('abc');
  assert.deepEqual(writes, ['a']);
  tick(800);
  sink.push('abcd');
  await sink.flush();
  assert.deepEqual(writes, ['a', 'abcd']);
});

test('flush sends the newest text that was held back', async () => {
  const { sink, writes } = setup();
  sink.push('a');
  sink.push('ab');
  await sink.flush();
  assert.deepEqual(writes, ['a', 'ab']);
});

test('flush with nothing new writes nothing', async () => {
  const { sink, writes } = setup();
  await sink.flush();
  sink.push('a');
  await sink.flush();
  await sink.flush();
  assert.deepEqual(writes, ['a']);
});

test('a write in flight is never doubled; a failed write does not stop later ones', async () => {
  let t = 0;
  const writes: string[] = [];
  let fail = true;
  const sink = partialSink(
    async (text) => {
      writes.push(text);
      if (fail) {
        fail = false;
        throw new Error('offline');
      }
    },
    0,
    () => t,
  );
  sink.push('a');
  sink.push('ab');
  await sink.flush();
  t += 1;
  sink.push('abc');
  await sink.flush();
  assert.deepEqual(writes, ['a', 'ab', 'abc']);
});

test('drain waits for the write in flight but sends nothing new', async () => {
  const { sink, writes } = setup();
  sink.push('a');
  sink.push('ab');
  await sink.drain();
  assert.deepEqual(writes, ['a']);
});

test('a write that throws at once does not throw from push', async () => {
  const sink = partialSink(
    () => {
      throw new Error('sync');
    },
    0,
    () => 0,
  );
  assert.doesNotThrow(() => sink.push('a'));
  await sink.flush();
});
