// hodi - A thread: answers that go on from each other on Today (functions `deeper`).
// Pure file.

import type { Block } from '@/lib/blocks';

export type Turn = { question: string | null; answer: string };

/** Same as DEEPER_MAX_TURNS in functions/src/deeper.ts: then the thread ends by itself. */
export const MAX_TURNS = 5;
/** Shorter answers give AI nothing to go on, unless they are part of a thread. */
const MIN_CHARS = 20;

/**
 * The thread after a block is finished. An answer to a question offered by the
 * thread goes on with it; an edited answer cuts the thread there; any other
 * block starts a new one. Null: nothing to ask about.
 */
export function nextThread(thread: readonly Turn[], offered: readonly string[], block: Block): Turn[] | null {
  const turn: Turn = { question: block.question, answer: block.body.trim() };
  if (!turn.answer) return null;
  const at = turn.question === null ? -1 : thread.findIndex((t) => t.question === turn.question);
  if (at > 0) return [...thread.slice(0, at), turn];
  if (turn.question !== null && offered.includes(turn.question)) {
    return thread.length < MAX_TURNS ? [...thread, turn] : null;
  }
  return turn.answer.length >= MIN_CHARS ? [turn] : null;
}

/** Finds a block again after others were added or dropped. */
export const blockKey = (b: Block): string => `${b.time ?? ''}|${b.question ?? ''}`;
