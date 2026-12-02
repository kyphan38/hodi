// Pure rules for a running AI job mark (users/{uid}/meta/aiJob_<key>).
// Kept apart from firebase-admin so the app tests can import it.

export type JobMark = { status: 'pending' | 'done' | 'error'; runId: string; startedAt: number; expiresAt: number; updatedAt: number; error?: string };

/** A pending mark blocks a second run until it expires (the function timeout plus a margin). */
export function isRunning(mark: Partial<JobMark> | undefined, now: number): boolean {
  return mark?.status === 'pending' && typeof mark.expiresAt === 'number' && mark.expiresAt > now;
}

export function pendingMark(runId: string, now: number, ttlMs: number): JobMark {
  return { status: 'pending', runId, startedAt: now, expiresAt: now + ttlMs, updatedAt: now };
}
