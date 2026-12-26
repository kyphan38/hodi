'use client';

import Link from 'next/link';

import { addDays, dayHead, dayTiny } from '@/lib/day';

export const dayHref = (d: string, today: string) => (d === today ? '/' : `/day/?d=${d}`);

/** One calendar day back and forward, blank days too. (Swipe and older/newer skip blank days.) */
function turns(day: string, today: string) {
  return { prev: addDays(day, -1), next: day < today ? addDays(day, 1) : null };
}

export function scrollToTop() {
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/** "‹ THU 17 DEC ›" in the top bar. Tap the date to scroll to the top. */
export function DayTitle({ day, today }: { day: string; today: string }) {
  const { prev, next } = turns(day, today);
  // Wide padding, pulled back by the margin: easy to tap without a taller bar.
  const arrow = '-my-3 px-4 py-3 text-[15px] leading-none hover:text-ink';

  return (
    <div className="-ml-4 flex items-baseline whitespace-nowrap">
      <Link href={dayHref(prev, today)} aria-label={`Previous day, ${dayTiny(prev)}`} className={arrow}>
        ‹
      </Link>
      <button type="button" onClick={scrollToTop} className="-mx-1 py-2 uppercase">
        {dayHead(day, today)}
      </button>
      {next && (
        <Link href={dayHref(next, today)} aria-label={`Next day, ${dayTiny(next)}`} className={arrow}>
          ›
        </Link>
      )}
    </div>
  );
}

/** "‹ 16 Dec      18 Dec ›" under the editor: after writing, the next day is one tap away. */
export default function DayTurn({ day, today }: { day: string; today: string }) {
  const { prev, next } = turns(day, today);
  const link = 'py-2 hover:text-ink';

  return (
    <nav aria-label="Change day" className="mt-10 flex justify-between font-mono text-[11px] text-faint">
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
