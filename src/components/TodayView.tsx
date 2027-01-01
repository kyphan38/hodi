'use client';

import Link from 'next/link';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react';

import { DayTitle } from '@/components/DayTurn';
import DeeperLine from '@/components/DeeperLine';
import GoalsBlock from '@/components/GoalsBlock';
import GrowText from '@/components/GrowText';
import OnThisDay from '@/components/OnThisDay';
import VoiceWord from '@/components/VoiceWord';
import { lessonFor } from '@/lib/ai';
import { LetterArrived } from '@/components/Letters';
import { ReviewInvites } from '@/components/ReviewView';
import StatusDot from '@/components/StatusDot';
import TopBar from '@/components/TopBar';
import { useUid } from '@/components/AuthGate';
import { useDailyQuestions } from '@/hooks/useDailyQuestions';
import { useDeeper } from '@/hooks/useDeeper';
import { usePage } from '@/hooks/usePage';
import { useSaveShortcut } from '@/hooks/useSaveShortcut';
import { lastInputAt } from '@/lib/activity';
import { answered, parseBlocks, serializeBlocks, type Block } from '@/lib/blocks';
import { blockKey } from '@/lib/deeper';
import { addDays, countWords, dayOf, timeLabel } from '@/lib/day';
import { entryKey } from '@/lib/page-data';
import { aiLangStore, aiStore, questionsStore } from '@/lib/prefs';
import { TOPICS, nextQuestion, type TopicPick } from '@/lib/questions';
import { useMyQuestions } from '@/hooks/useMyQuestions';
import { recentBlankDays } from '@/lib/journal';
import { useJournal } from '@/contexts/JournalContext';
import { needsSupport, SUPPORT_LINE } from '@/lib/safety';

/** Left open past 04:00: only move to the new page after a long typing pause. */
const IDLE_MS = 10 * 60_000;

/**
 * Today's page. Moves to the new day when the app returns to the foreground
 * after 04:00 (yesterday's text is flushed when the old page unmounts - nothing lost).
 */
export default function TodayView() {
  const uid = useUid();
  const [day, setDay] = useState(() => dayOf(Date.now()));

  useEffect(() => {
    const check = (returning: boolean) => {
      const next = dayOf(Date.now());
      if (next === day) return;
      if (!returning && Date.now() - lastInputAt() < IDLE_MS) return;
      setDay(next);
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') check(true);
    };
    const timer = setInterval(() => check(false), 60_000);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [day]);

  return <TodayPage key={day} uid={uid} day={day} />;
}

function TodayPage({ uid, day }: { uid: string; day: string }) {
  return (
    <main className="paper">
      <TopBar
        current="today"
        left={<DayTitle day={day} today={day} />}
      />
      <GoalsBlock uid={uid} today={day} />
      <BlockPage uid={uid} day={day} ai />
      <div className="mt-14 space-y-6 pb-[40dvh] empty:hidden">
        <LetterArrived uid={uid} today={day} />
        <YesterdayInvite today={day} />
        <ReviewInvites today={day} />
        <OnThisDay today={day} />
      </div>
    </main>
  );
}

/**
 * Writes one day as blocks: question, text, "done", next question. Used by
 * today's page and by past days after "edit". The caller remounts it per day.
 */
export function BlockPage({
  uid,
  day,
  ai = false,
  onClose,
}: {
  uid: string;
  day: string;
  /** Let AI pick questions. Only today: AI reads the days before the page. */
  ai?: boolean;
  /** Shows "done" on the empty new block, to leave the writing view. */
  onClose?: () => void;
}) {
  const questionsOn =
    useSyncExternalStore(questionsStore.subscribe, questionsStore.get, questionsStore.getServer) === 'on';
  const aiOn = useSyncExternalStore(aiStore.subscribe, aiStore.get, aiStore.getServer) === 'on';
  const [skip, setSkip] = useState(0);
  // True once a question was moved on (done, another, a question). Only then does a
  // new question fade in: the first one, when the app opens, is simply there.
  const [moved, setMoved] = useState(false);
  const [freeWrite, setFreeWrite] = useState(false);
  // A chosen topic stays until "any" is picked; null = rotate through all topics.
  const [topic, setTopic] = useState<TopicPick | null>(null);
  // The user's own questions (H3): mixed in, and a "mine" topic.
  const mine = useMyQuestions(uid).texts;
  const [pickingTopic, setPickingTopic] = useState(false);
  // The open block. null = nothing written in the new block yet (showing the prompt question).
  const [editing, setEditing] = useState<number | null>(null);
  const [flash, setFlash] = useState(0);
  // Counts deliberate switches of the open block (tap a block, "done"). The
  // field then loads the new text even mid-composition (Vietnamese keyboard).
  const [opens, setOpens] = useState(0);
  const activeRef = useRef<HTMLTextAreaElement>(null);
  const firstQuestion = useRef<string | null>(null);

  const getPrompt = useCallback(() => firstQuestion.current, []);
  const page = usePage(uid, entryKey(day), getPrompt);
  const blocks = useMemo(() => parseBlocks(page.text), [page.text]);
  const last = blocks.length - 1;

  useEffect(() => {
    firstQuestion.current = blocks.find((b) => b.question)?.question ?? null;
  }, [blocks]);

  // Prompt: the next question not answered today. "another" moves one on.
  // AI (PLAN-ai #6, #8): a follow-up on a promise, then the day's picked question.
  const picks = useDailyQuestions(uid, day, ai && aiOn && questionsOn, mine);
  const suggestion = nextQuestion(day, answered(blocks), skip, picks, topic, mine);
  const composing = editing === null;
  // Questions that go on from the block just finished; one taken replaces the suggestion.
  const deeper = useDeeper(day, ai && aiOn && questionsOn);
  const activeQuestion = composing ? (questionsOn && !freeWrite ? (deeper.question ?? suggestion.question) : null) : blocks[editing]?.question;

  const write = (next: Block[]) => page.setText(serializeBlocks(next));

  const onActiveChange = (value: string) => {
    if (composing) {
      if (value === '') return;
      // The first character opens a new block, stamped with the start time.
      const block: Block = { time: timeLabel(Date.now()), question: activeQuestion, body: value };
      setEditing(blocks.length);
      write([...blocks, block]);
      return;
    }
    // Clearing the newest block's text → drop the block, back to the start
    // (question + "another · free write"). Same textarea, so focus stays.
    if (value === '' && editing === last) {
      setEditing(null);
      write(blocks.slice(0, -1));
      return;
    }
    write(blocks.map((b, i) => (i === editing ? { ...b, body: value } : b)));
  };

  /** Spoken words (H2) join the end of the open block, or start a new one. */
  const addSpoken = (text: string) => {
    const body = activeBody.trimEnd();
    onActiveChange(body ? `${body}${body.endsWith('\n') ? '' : ' '}${text}` : text);
  };

  // H9: a kept lesson that fits the block just finished, as one faint line under it.
  const [lesson, setLesson] = useState<{ index: number; text: string } | null>(null);

  /** "done": close the block (drop it if empty), the next question appears. */
  const done = () => {
    if (editing === null) return;
    const finished = blocks[editing];
    if (ai && aiOn && finished && finished.body.trim().length >= 20) {
      const index = editing;
      lessonFor(finished.body)
        .then((r) => setLesson(r.lesson ? { index, text: r.lesson.text } : null))
        .catch(() => {});
    }
    if (finished) deeper.finished(finished, blocks);
    setMoved(true);
    const kept = blocks.filter((b, i) => i !== editing || b.body.trim() !== '');
    if (kept.length !== blocks.length) write(kept);
    setEditing(null);
    setOpens((n) => n + 1);
    setFreeWrite(false);
    page.flush();
    setFocusAsk((n) => n + 1);
  };

  const close =
    onClose &&
    (() => {
      page.flush();
      onClose();
    });

  // Focus once the field is in the page (reopening an old block, or just after "done").
  const [focusAsk, setFocusAsk] = useState(0);
  useEffect(() => {
    if (focusAsk === 0) return;
    const el = activeRef.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    el.setSelectionRange(el.value.length, el.value.length);
  }, [focusAsk]);

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      done();
    }
  };

  useSaveShortcut(() => {
    page.flush();
    setFlash((n) => n + 1);
  });

  // App opens → caret in the new block's field. On a long page, scroll down to it.
  const focusedOnce = useRef(false);
  useEffect(() => {
    if (!page.loaded || focusedOnce.current) return;
    focusedOnce.current = true;
    activeRef.current?.focus({ preventScroll: true });
    const doc = document.documentElement;
    if (doc.scrollHeight > window.innerHeight * 1.6) window.scrollTo({ top: doc.scrollHeight });
  }, [page.loaded]);

  const link = 'py-1 font-mono text-[11px] tracking-[0.04em] text-faint hover:text-ink';
  const activeBody = composing ? '' : (blocks[editing]?.body ?? '');

  return (
    <>
      {blocks.length > 0 && (
        <ol className="mt-8 space-y-1">
          {blocks.map((b, i) => {
            // The last open block is in the field below (same textarea, focus stays).
            if (i === editing && i === last) return null;
            if (i === editing) {
              return (
                <li key={`edit-${i}`} className="py-2">
                  <BlockEditor
                    block={b}
                    textareaRef={activeRef}
                    onChange={onActiveChange}
                    onKeyDown={onKeyDown}
                    onDone={done}
                    voice={<VoiceWord onText={addSpoken} />}
                  />
                </li>
              );
            }
            return (
              <li key={`b-${i}`}>
                <button
                  type="button"
                  onClick={() => {
                    setEditing(i);
                    setOpens((n) => n + 1);
                    setFocusAsk((n) => n + 1);
                  }}
                  className="group flex w-full items-baseline gap-4 py-2 text-left"
                >
                  <span className="w-11 shrink-0 font-mono text-[11px] text-faint">{b.time ?? ''}</span>
                  <span className="min-w-0 flex-1">
                    {b.question && <span className="block text-[14px] text-faint">{b.question}</span>}
                    <span className="block whitespace-pre-wrap text-[15px] text-muted group-hover:text-ink">
                      {b.body.trim() || '…'}
                    </span>
                    {lesson?.index === i && <span className="fade-in mt-1 block text-[13px] text-faint">lesson: {lesson.text}</span>}
                  </span>
                </button>
                {composing && deeper.offer?.key === blockKey(b) && (
                  <DeeperLine
                    question={deeper.offer.question}
                    onTake={() => {
                      setMoved(true);
                      setFreeWrite(false);
                      deeper.take();
                      setFocusAsk((n) => n + 1);
                    }}
                    onAnother={deeper.another}
                  />
                )}
              </li>
            );
          })}
        </ol>
      )}

      {(composing || editing === last) && (
        <div className={blocks.length > (composing ? 0 : 1) ? 'mt-10' : 'mt-8'}>
          <BlockEditor
            key="active"
            block={{ time: null, question: activeQuestion ?? null, body: activeBody }}
            openKey={opens}
            placeholder={activeQuestion ? '' : 'Write anything.'}
            textareaRef={activeRef}
            onChange={onActiveChange}
            onKeyDown={onKeyDown}
            onDone={composing ? close : done}
            fadeQuestion={moved}
            voice={<VoiceWord onText={addSpoken} />}
            links={
              composing ? (
                <div className="min-w-0">
                <p className="flex gap-2 whitespace-nowrap">
                  {activeQuestion ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setMoved(true);
                          if (deeper.question) deeper.another();
                          else setSkip(suggestion.skip + 1);
                        }}
                        className={link}
                      >
                        another
                      </button>
                      <span className="py-1 text-[11px] text-faint">·</span>
                      <button
                        type="button"
                        aria-expanded={pickingTopic}
                        onClick={() => setPickingTopic((v) => !v)}
                        className={topic ? link.replace('text-faint', 'text-muted') : link}
                      >
                        {topic ?? 'topic'}
                      </button>
                      <span className="py-1 text-[11px] text-faint">·</span>
                      <button type="button" onClick={() => {
                          setFreeWrite(true);
                          deeper.leave();
                        }} className={link}>
                        free write
                      </button>
                    </>
                  ) : (
                    questionsOn && (
                      <button
                        type="button"
                        onClick={() => {
                          setMoved(true);
                          setFreeWrite(false);
                        }}
                        className={link}
                      >
                        a question
                      </button>
                    )
                  )}
                </p>
                {pickingTopic && activeQuestion && (
                  <p className="flex flex-wrap gap-x-2 whitespace-nowrap" role="group" aria-label="Question topic">
                    {[null, ...TOPICS, ...(mine.length ? (['mine'] as const) : [])].map((t) => (
                      <button
                        key={t ?? 'any'}
                        type="button"
                        aria-pressed={topic === t}
                        onClick={() => {
                          deeper.leave();
                          setTopic(t);
                          setSkip(0);
                          setMoved(true);
                          setPickingTopic(false);
                        }}
                        className={topic === t ? link.replace('text-faint', 'text-ink') : link}
                      >
                        {t ?? 'any'}
                      </button>
                    ))}
                  </p>
                )}
                </div>
              ) : null
            }
          />
        </div>
      )}

      {needsSupport(page.text) && <SupportLine />}

      <StatusDot status={page.status} words={countWords(page.text)} flash={flash} />
    </>
  );
}

/** A block being written: faint question above (stays while typing), the field, then "done". */
function BlockEditor({
  block,
  placeholder,
  textareaRef,
  onChange,
  onKeyDown,
  onDone,
  links,
  fadeQuestion = false,
  voice,
  openKey,
}: {
  block: Block;
  placeholder?: string;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  onChange: (value: string) => void;
  onKeyDown: (e: KeyboardEvent<HTMLTextAreaElement>) => void;
  onDone?: () => void;
  links?: ReactNode;
  /** A new question fades in (opacity only: the field below must not move). */
  fadeQuestion?: boolean;
  /** Speech to text (H2), next to "done". */
  voice?: ReactNode;
  /** See GrowText: changes when another block is opened in this field. */
  openKey?: number;
}) {
  return (
    <div
      className="page-text cursor-text"
      onClick={(e) => {
        if (e.target === e.currentTarget) textareaRef.current?.focus();
      }}
    >
      {block.question && (
        // Keyed by the question, so a new one is a new element and plays the fade.
        <p key={block.question} className={`mb-2 text-faint${fadeQuestion ? ' fade-in' : ''}`}>
          {block.question}
        </p>
      )}
      <GrowText
        value={block.body}
        onChange={onChange}
        placeholder={placeholder}
        label={block.question ?? 'Free write'}
        onKeyDown={onKeyDown}
        textareaRef={textareaRef}
        openKey={openKey}
      />
      <div className="mt-3 flex items-baseline justify-between gap-4">
        {links ?? <span />}
        <span className="flex shrink-0 items-baseline gap-4 whitespace-nowrap">
          {voice}
          {onDone && (
            <button type="button" onClick={onDone} className="py-1 font-mono text-[11px] tracking-[0.04em] text-faint hover:text-ink">
              done
            </button>
          )}
        </span>
      </div>
    </div>
  );
}

/** Shown when today's text has signs of self-harm (lib/safety). Works with AI off. */
function SupportLine() {
  const lang = useSyncExternalStore(aiLangStore.subscribe, aiLangStore.get, aiLangStore.getServer);
  return <p className="mt-10 text-[14px] leading-relaxed text-muted">{SUPPORT_LINE[lang]}</p>;
}

/** A faint link when yesterday's page is blank, in the same place as the review invites. */
function YesterdayInvite({ today }: { today: string }) {
  const { entries, loaded } = useJournal();
  if (!loaded || recentBlankDays(entries, today, 1).length === 0) return null;
  return (
    <p>
      <Link href={`/day/?d=${addDays(today, -1)}`} className="text-[14px] text-faint hover:text-muted">
        Yesterday is blank. Write it?
      </Link>
    </p>
  );
}
