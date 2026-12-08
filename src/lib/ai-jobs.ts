'use client';

// ============================================================
// hodi - "Still working" marks for long AI runs
//
// users/{uid}/meta/aiJob_<name> is written by Cloud Functions while a run is
// going (see functions/src/job-lock.ts). The app reads it so a reload keeps
// the wait line and a second tap is not sent.
// ============================================================

import { doc, onSnapshot } from 'firebase/firestore';
import { useEffect, useState } from 'react';

import { getDb } from '@/lib/firebase-client';

type Mark = { status?: string; expiresAt?: number; partial?: unknown };

/** True while the server runs job `name`; flips back by itself when the mark expires. */
export function useJobRunning(uid: string, name: string | null): boolean {
  return useJob(uid, name).running;
}

/** `partial`: the text written so far by a job that streams its answer (empty if none). */
export function useJob(uid: string, name: string | null): { running: boolean; partial: string } {
  const [seen, setSeen] = useState<{ name: string; mark: Mark | null }>({ name: '', mark: null });
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!name) return;
    const id = `aiJob_${name.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 100)}`;
    return onSnapshot(
      doc(getDb(), 'users', uid, 'meta', id),
      (snap) => {
        setSeen({ name, mark: snap.exists() ? (snap.data() as Mark) : null });
        setNow(Date.now());
      },
      () => setSeen({ name, mark: null }),
    );
  }, [uid, name]);

  const current = name && seen.name === name ? seen.mark : null;
  const until = current?.status === 'pending' && typeof current.expiresAt === 'number' ? current.expiresAt : 0;
  useEffect(() => {
    if (!until) return;
    const t = setTimeout(() => setNow(Date.now()), Math.max(0, until - Date.now()) + 50);
    return () => clearTimeout(t);
  }, [until]);
  const running = until > now;
  return { running, partial: running && typeof current?.partial === 'string' ? current.partial : '' };
}
