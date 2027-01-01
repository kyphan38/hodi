/** The next question on the same topic, one faint line under the block just finished. */
export default function DeeperLine({
  question,
  onTake,
  onAnother,
}: {
  question: string;
  onTake: () => void;
  onAnother: () => void;
}) {
  return (
    <p className="fade-in flex items-baseline gap-4 pb-2 pl-15">
      <button type="button" onClick={onTake} className="min-w-0 flex-1 py-1 text-left text-[14px] text-muted hover:text-ink">
        › {question}
      </button>
      <button
        type="button"
        aria-label="Ask it another way"
        onClick={onAnother}
        className="shrink-0 py-1 font-mono text-[11px] tracking-[0.04em] text-faint hover:text-ink"
      >
        another
      </button>
    </p>
  );
}
