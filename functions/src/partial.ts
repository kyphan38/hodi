// Throttled writes of a growing text (a streamed AI answer) to a job mark.
// Pure: the writer is passed in, so the app tests can import it.

export type PartialSink = {
  /** Newest text so far. Written at most once per `gapMs`; older unsent text is dropped. */
  push(text: string): void;
  /** Waits for the write in flight and sends the newest text if it was not sent yet. */
  flush(): Promise<void>;
  /** Waits for the write in flight only (after a failure: nothing more to show). */
  drain(): Promise<void>;
};

export function partialSink(write: (text: string) => Promise<void>, gapMs: number, now: () => number = Date.now): PartialSink {
  let latest = '';
  let sent = '';
  let lastAt = -Infinity;
  let inFlight: Promise<void> | null = null;

  const send = () => {
    if (inFlight || latest === sent) return;
    const text = latest;
    lastAt = now();
    // A failed write is skipped: the final result is what counts.
    inFlight = Promise.resolve()
      .then(() => write(text))
      .catch(() => {})
      .then(() => {
        sent = text;
        inFlight = null;
      });
  };

  return {
    push(text) {
      latest = text;
      if (now() - lastAt >= gapMs) send();
    },
    async flush() {
      while (inFlight) await inFlight;
      send();
      while (inFlight) await inFlight;
    },
    async drain() {
      while (inFlight) await inFlight;
    },
  };
}
