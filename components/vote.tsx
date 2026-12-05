'use client';
import { createContext, useContext, useState } from 'react';
import { ThumbsDown, ThumbsUp } from 'lucide-react';

type Ctx = { sessionId: string; votes: Record<string, number> };
const VoteContext = createContext<Ctx | null>(null);

export function VoteProvider({ sessionId, votes, children }: Ctx & { children: React.ReactNode }) {
  return <VoteContext.Provider value={{ sessionId, votes }}>{children}</VoteContext.Provider>;
}

/**
 * Small "was this useful?" control. Saves immediately and optimistically; clicking the active thumb removes the vote.
 * `context` is a snapshot of what was rated (title, status) so the data stays interpretable after analysis changes.
 */
export function Vote({
  target,
  context,
  label = 'Was this useful?',
  compact = false,
}: {
  target: string;
  context?: Record<string, string | number | boolean | null>;
  label?: string;
  /** Thumbs only; the label is kept for screen readers and the "Thanks" confirmation still shows. */
  compact?: boolean;
}) {
  const ctx = useContext(VoteContext);
  const [vote, setVote] = useState<number>(ctx?.votes[target] ?? 0);
  const [thanks, setThanks] = useState(false);
  if (!ctx) return null;
  async function send(v: number) {
    const next = vote === v ? 0 : v;
    const prev = vote;
    setVote(next);
    setThanks(next !== 0);
    try {
      const r = await fetch(`/api/sessions/${ctx!.sessionId}/feedback`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ target, vote: next, context }),
      });
      if (!r.ok) throw new Error();
    } catch {
      setVote(prev);
      setThanks(false);
    }
  }
  return (
    <span className={'vote' + (compact ? ' compact' : '')} role="group" aria-label={label}>
      {(!compact || thanks) && <span className="vote-label">{thanks ? 'Thanks' : label}</span>}
      <button type="button" className={vote === 1 ? 'on up' : ''} aria-pressed={vote === 1} aria-label="Useful" onClick={() => send(1)}>
        <ThumbsUp size={14} />
      </button>
      <button type="button" className={vote === -1 ? 'on down' : ''} aria-pressed={vote === -1} aria-label="Not useful or wrong" onClick={() => send(-1)}>
        <ThumbsDown size={14} />
      </button>
    </span>
  );
}
