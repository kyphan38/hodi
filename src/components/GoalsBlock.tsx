'use client';

import { useEffect, useRef, useState } from 'react';

import { useSaveOnLeave } from '@/hooks/useSaveOnLeave';
import { monthLabel, monthOf } from '@/lib/day';
import { CERTS_ID, GOALS_MAX, goalLines } from '@/lib/goal-lines';
import { saveGoals, watchGoals, type Goals } from '@/lib/goals';

const SAVE_MS = 800;
const label = 'font-mono text-[11px] tracking-[0.04em] text-faint';

/** Top of Today: this month's goals and the exam plan. Tap to edit. */
export default function GoalsBlock({ uid, today }: { uid: string; today: string }) {
  const [goals, setGoals] = useState<Goals | null>(null);
  const [editing, setEditing] = useState(false);
  useEffect(() => watchGoals(uid, setGoals), [uid]);
  if (!goals) return null;

  const month = monthOf(today);
  if (editing) return <GoalsEditor uid={uid} month={month} goals={goals} onDone={() => setEditing(false)} />;

  const lines = goalLines(goals[month] ?? '');
  const certs = goalLines(goals[CERTS_ID] ?? '');
  return (
    <button type="button" onClick={() => setEditing(true)} className="group mt-8 block w-full text-left">
      <span className={`${label} group-hover:text-ink`}>{lines.length ? monthLabel(month).toLowerCase() : 'goals'}</span>
      {lines.map((l, i) => (
        <span key={i} className="mt-1 block text-[15px] text-muted group-hover:text-ink">
          {l}
        </span>
      ))}
      {certs.length > 0 && <span className="mt-3 block text-[13px] text-faint">{certs.join(' · ')}</span>}
    </button>
  );
}

function GoalsEditor({ uid, month, goals, onDone }: { uid: string; month: string; goals: Goals; onDone: () => void }) {
  return (
    <section className="mt-8 space-y-4">
      <GoalsField uid={uid} id={month} name={monthLabel(month).toLowerCase()} start={goals[month] ?? ''} rows={5} focus />
      <GoalsField uid={uid} id={CERTS_ID} name="certs" start={goals[CERTS_ID] ?? ''} rows={4} />
      <p className="text-right">
        <button type="button" onClick={onDone} className={`${label} py-1 hover:text-ink`}>
          done
        </button>
      </p>
    </section>
  );
}

/** Saves while typing, and at once when the field or the app is left. */
function GoalsField({ uid, id, name, start, rows, focus = false }: { uid: string; id: string; name: string; start: string; rows: number; focus?: boolean }) {
  // null until the first key, so an untouched field still follows other devices.
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? start;
  const pending = useSaveOnLeave();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const change = (next: string) => {
    setDraft(next);
    pending.set(() => saveGoals(uid, id, next));
    clearTimeout(timer.current);
    timer.current = setTimeout(pending.flush, SAVE_MS);
  };
  return (
    <label className="block">
      <span className={label}>{name}</span>
      <textarea
        autoFocus={focus}
        value={text}
        rows={Math.max(rows, text.split('\n').length)}
        maxLength={GOALS_MAX}
        placeholder="one per line"
        autoCapitalize="none"
        onChange={(e) => change(e.target.value)}
        onBlur={pending.flush}
        className="mt-1 block w-full resize-none border-b border-line bg-transparent pb-1 text-base placeholder:text-faint focus:border-faint focus-visible:outline-none"
      />
    </label>
  );
}
