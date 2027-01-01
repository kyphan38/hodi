'use client';

import { useRef, useState } from 'react';

import { deeperQuestions } from '@/lib/ai';
import { blockKey, MAX_TURNS, nextThread, type Turn } from '@/lib/deeper';
import { serializeBlocks, type Block } from '@/lib/blocks';
import { needsSupport } from '@/lib/safety';

type Offer = { key: string; questions: string[]; at: number };

/**
 * Questions that go on from the block just finished. They wait as one faint
 * line under that block (`offer`); once taken, `question` is the one to answer.
 * On an AI error nothing shows and Today works as usual.
 */
export function useDeeper(day: string, enabled: boolean) {
  const [offer, setOffer] = useState<Offer | null>(null);
  const [taken, setTaken] = useState(false);
  const thread = useRef<Turn[]>([]);
  const offered = useRef<string[]>([]);
  // Only the newest request may show its answer.
  const request = useRef(0);

  const finished = (block: Block, blocks: Block[]) => {
    const id = ++request.current;
    setOffer(null);
    setTaken(false);
    const next = enabled && !needsSupport(block.body) ? nextThread(thread.current, offered.current, block) : null;
    thread.current = next ?? [];
    offered.current = [];
    if (!next || next.length >= MAX_TURNS) return;
    deeperQuestions(day, next, serializeBlocks(blocks))
      .then(({ questions }) => {
        if (id !== request.current || questions.length === 0) return;
        offered.current = questions;
        setOffer({ key: blockKey(block), questions, at: 0 });
      })
      .catch((err) => console.warn('[ai] deeper failed', err));
  };

  /** The same topic asked another way; after the last one, back to the day's questions. */
  const another = () => {
    if (!offer) return;
    if (offer.at + 1 < offer.questions.length) setOffer({ ...offer, at: offer.at + 1 });
    else {
      setOffer(null);
      setTaken(false);
    }
  };

  const current = enabled && offer ? offer.questions[offer.at] : null;
  return {
    offer: current && offer && !taken ? { key: offer.key, question: current } : null,
    question: taken ? current : null,
    finished,
    another,
    take: () => setTaken(true),
    /** Back to the day's questions; the offer stays under its block. */
    leave: () => setTaken(false),
  };
}
