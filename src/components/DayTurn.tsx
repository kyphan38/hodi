'use client';

import Link from 'next/link';
import { useSyncExternalStore } from 'react';

import { typingStore } from '@/lib/activity';
import { addDays, dayTiny } from '@/lib/day';

export const dayHref = (d: string, today: string) => (d === today ? '/' : `/day/?d=${d}`);

/**
 * "‹ 22 Dec      24 Dec ›": one calendar day back or forward, blank days too,
 * so missed days can be filled in one after another. (Swipe and older/newer
 * skip blank days.) Fades while typing, like TopBar, unless `steady`.
 */
export default function DayTurn({
  day,
  today,
  steady = false,
  className = '',
}: {
  day: string;
  today: string;
  /** Stay visible while typing (the row under the editor, next to "done"). */
  steady?: boolean;
  className?: string;
}) {
  const typing = useSyncExternalStore(typingStore.subscribe, typingStore.get, typingStore.getServer);
  const prev = addDays(day, -1);
  const next = day < today ? addDays(day, 1) : null;
  const link = 'py-2 hover:text-ink';

  return (
    <nav
      aria-label="Change day"
      className={`flex justify-between font-mono text-[11px] text-faint transition-opacity duration-700 ${className}`}
      style={{ opacity: typing && !steady ? 0.12 : 1 }}
    >
      <Link href={dayHref(prev, today)} aria-label={`Previous day, ${dayTiny(prev)}`} className={`${link} pr-4`}>
        ‹ {dayTiny(prev)}
      </Link>
      {next && (
        <Link href={dayHref(next, today)} aria-label={`Next day, ${dayTiny(next)}`} className={`${link} pl-4`}>
          {next === today ? 'today' : dayTiny(next)} ›
        </Link>
      )}
    </nav>
  );
}
