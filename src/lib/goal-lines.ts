// ============================================================
// hodi - Goals as lines. Pure file: no React, no Firestore.
// ============================================================

/** Doc id of the exam plan: it stays when the month changes. */
export const CERTS_ID = 'certs';

export const GOALS_MAX = 2000;

/** One goal per line. Pasted list marks ("- ", "* ", "• ") are dropped. */
export function goalLines(text: string): string[] {
  return text
    .split('\n')
    .map((l) => l.trim().replace(/^[-*•](\s+|$)/, ''))
    .filter((l) => l !== '');
}
