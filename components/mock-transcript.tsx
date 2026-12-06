'use client';
import { useMemo } from 'react';
import { Pause as PauseIcon } from 'lucide-react';
import type { Pause, ReportV2, Word } from '@/lib/report';
import { wordBeforePause } from '@/lib/disfluency';
import { restartIndexes, wording } from '@/lib/wording';

/**
 * One mock interview answer, marked the same way as a practice report: fillers, restarted phrases, weak words and
 * pauses inside a sentence. Clicking a word plays the answer from there (when the recording is still available).
 */
export function MockTranscript({
  words,
  pauses,
  restartCount,
  onSeek,
}: {
  words: Word[];
  pauses?: Pause[];
  restartCount?: number;
  onSeek?: (t: number) => void;
}) {
  const marks = useMemo(() => {
    // the wording helpers read a report; an answer has the same word and pause shape
    const report = {
      words,
      delivery: { restartCount, pauses: pauses ?? [] },
    } as unknown as ReportV2;
    const pauseAfter = new Map<number, number>();
    for (const p of pauses ?? []) {
      if (!p.hesitation) continue;
      const i = wordBeforePause(words, p.start);
      if (i >= 0) pauseAfter.set(i, p.duration);
    }
    return { restart: restartIndexes(report), weak: wording(report).weak.idx, pauseAfter };
  }, [words, pauses, restartCount]);
  return (
    <div className="mock-transcript-body">
      <ul className="transcript-legend" aria-label="What the colors mean">
        <li>
          <span className="swatch filler" /> “um” and “uh”
        </li>
        <li>
          <span className="swatch restart" /> restarted phrase
        </li>
        <li>
          <span className="swatch weak" /> weak word
        </li>
        {pauses && (
          <li>
            <span className="pause-mark" aria-hidden>
              <PauseIcon size={10} />
            </span>{' '}
            pause inside a sentence
          </li>
        )}
      </ul>
      <p className="verbatim">
        {words.map((w, i) => (
          <span key={i}>
            <button
              type="button"
              className={
                'word' +
                (w.filler ? ' filler' : '') +
                (marks.restart.has(i) ? ' restart' : '') +
                (marks.weak.has(i) ? ' weak' : '')
              }
              onClick={onSeek ? () => onSeek(w.t0) : undefined}
              disabled={!onSeek}
            >
              {w.w}
            </button>
            {marks.pauseAfter.has(i) && (
              <span
                className="pause-mark"
                title={`${marks.pauseAfter.get(i)!.toFixed(1)} s pause inside a sentence`}
              >
                <PauseIcon size={10} aria-hidden />
                {marks.pauseAfter.get(i)!.toFixed(1)} s
              </span>
            )}{' '}
          </span>
        ))}
      </p>
    </div>
  );
}
