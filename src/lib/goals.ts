// ============================================================
// hodi - Goals: users/{uid}/goals/{YYYY-MM | 'certs'}
// A few lines to look at on Today. No ticks, no progress (rule #5).
// Never deleted (rule #6): an old month stays, clearing one saves ''.
// ============================================================

import { collection, doc, onSnapshot, setDoc, type Unsubscribe } from 'firebase/firestore';

import { getDb } from '@/lib/firebase-client';
import { GOALS_MAX } from '@/lib/goal-lines';

/** Text by doc id. */
export type Goals = Record<string, string>;

export function watchGoals(uid: string, onData: (goals: Goals) => void): Unsubscribe {
  return onSnapshot(
    collection(getDb(), 'users', uid, 'goals'),
    { includeMetadataChanges: true },
    (snap) => {
      // An empty cache is not "no goals": wait for the server, or an edit could overwrite them.
      if (snap.empty && snap.metadata.fromCache) return;
      onData(Object.fromEntries(snap.docs.map((d) => [d.id, String(d.data().text ?? '')])));
    },
    (err) => console.warn('[goals]', err),
  );
}

export function saveGoals(uid: string, id: string, text: string): void {
  void setDoc(doc(getDb(), 'users', uid, 'goals', id), {
    text: text.normalize('NFC').slice(0, GOALS_MAX),
    updatedAt: Date.now(),
  }).catch((err) => console.warn('[goals] save', err));
}
