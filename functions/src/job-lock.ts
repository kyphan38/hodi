// One AI run at a time per key. The mark lives in users/{uid}/meta/aiJob_<key>
// (owner read, server write), so the app can show "working" after a reload and
// a second tap does not pay for the same run. Results go to their own docs.

import { getFirestore } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/https';

import { isRunning, pendingMark, type JobMark } from './job-state.ts';

export async function withJobLock<T>(uid: string, key: string, ttlMs: number, work: () => Promise<T>): Promise<T> {
  const ref = getFirestore().doc(`users/${uid}/meta/aiJob_${key.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 100)}`);
  const runId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  await getFirestore().runTransaction(async (tx) => {
    const cur = (await tx.get(ref)).data() as Partial<JobMark> | undefined;
    if (isRunning(cur, Date.now())) throw new HttpsError('already-exists', 'Still working on it.');
    tx.set(ref, pendingMark(runId, Date.now(), ttlMs));
  });
  // Only the run that owns the mark may close it (a late run must not clear a newer one).
  const close = (patch: Partial<JobMark>) =>
    getFirestore()
      .runTransaction(async (tx) => {
        const cur = (await tx.get(ref)).data() as Partial<JobMark> | undefined;
        if (cur?.runId === runId) tx.set(ref, { ...patch, updatedAt: Date.now() }, { merge: true });
      })
      .catch(() => {});
  try {
    const out = await work();
    await close({ status: 'done' });
    return out;
  } catch (err) {
    await close({ status: 'error', error: err instanceof Error ? err.message.slice(0, 300) : 'failed' });
    throw err;
  }
}
