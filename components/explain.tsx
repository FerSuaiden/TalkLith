'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, BookOpenText, Clock3, ExternalLink, Shuffle, Users } from 'lucide-react';
import {
  AUDIENCES,
  READING_SECONDS,
  TRACKS,
  audienceLabel,
  type Briefing,
  type BriefingAudience,
  type BriefingTrack,
} from '@/lib/briefings';
import type { Exercise } from '@/lib/exercises';
import { Recorder } from './recorder';
import { formatDuration } from './ui';

type Topic = { id: string; title: string; track: BriefingTrack; kicker: string; words: number };
const RECENT_KEY = 'talklith.explain.recent';

/** Step 1: spin a random real topic (and a random listener) from a chosen track. */
export function ExplainSpinner({ topics }: { topics: Topic[] }) {
  const router = useRouter();
  const [track, setTrack] = useState<BriefingTrack | 'all'>('all');
  const [current, setCurrent] = useState<Topic | null>(null);
  const [display, setDisplay] = useState('Spin for a topic');
  const [spinning, setSpinning] = useState(false);
  const [audience, setAudience] = useState<BriefingAudience>('friend');
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const pool = useMemo(
    () => topics.filter((t) => track === 'all' || t.track === track),
    [topics, track],
  );
  useEffect(
    () => () => {
      if (timer.current) clearInterval(timer.current);
    },
    [],
  );
  function spin() {
    if (spinning || !pool.length) return;
    const recent: string[] = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
    const fresh = pool.filter((t) => !recent.includes(t.id));
    const choices = fresh.length ? fresh : pool;
    const pick = choices[Math.floor(Math.random() * choices.length)];
    setSpinning(true);
    let n = 0;
    timer.current = setInterval(() => {
      setDisplay(pool[Math.floor(Math.random() * pool.length)].title);
      if (++n >= 14) {
        clearInterval(timer.current!);
        setDisplay(pick.title);
        setCurrent(pick);
        setAudience(AUDIENCES[Math.floor(Math.random() * AUDIENCES.length)].id);
        setSpinning(false);
        localStorage.setItem(
          RECENT_KEY,
          JSON.stringify([pick.id, ...recent.filter((r) => r !== pick.id)].slice(0, 20)),
        );
      }
    }, 75);
  }
  return (
    <div className="explain-hero">
      <span className="eyebrow">READ &amp; EXPLAIN</span>
      <h1 className="explain-heading">Five minutes to learn it. Two to explain it.</h1>
      <p className="explain-lede">
        Spin a real topic, read a short article for five minutes, then explain it from memory to the
        listener you get. Your feedback checks what you understood, what you got wrong, and how
        clearly you said it.
      </p>
      <div className="explain-tracks" role="radiogroup" aria-label="Topic track">
        {TRACKS.map((t) => (
          <button
            key={t.id}
            role="radio"
            aria-checked={track === t.id}
            className={track === t.id ? 'active' : ''}
            onClick={() => setTrack(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div
        className={'explain-topic' + (spinning ? ' spinning' : current ? ' landed' : '')}
        aria-live="polite"
      >
        <span className="explain-topic-label">
          {spinning ? 'DRAWING…' : current ? 'YOUR TOPIC' : 'READY'}
        </span>
        <h2>{display}</h2>
        {current && !spinning && <p className="explain-kicker">{current.kicker}</p>}
      </div>
      {current && !spinning && (
        <div className="explain-audience">
          <Users size={15} />
          <span>Explain it to</span>
          <select
            value={audience}
            onChange={(e) => setAudience(e.target.value as BriefingAudience)}
            aria-label="Listener"
          >
            {AUDIENCES.map((a) => (
              <option key={a.id} value={a.id}>
                {a.short.toLowerCase()}
              </option>
            ))}
          </select>
        </div>
      )}
      <div className="explain-actions">
        <button
          className={current && !spinning ? 'button ghost' : 'button primary'}
          onClick={spin}
          disabled={spinning}
        >
          <Shuffle size={16} />
          {current ? 'Spin again' : 'Spin'}
        </button>
        {current && !spinning && (
          <button
            className="button primary"
            onClick={() => router.push(`/explain?topic=${current.id}&audience=${audience}`)}
          >
            <Clock3 size={16} />
            Start reading · 5:00
          </button>
        )}
      </div>
      <p className="quiet-note explain-footnote">
        {topics.length} topics from Wikipedia, used under CC BY-SA 4.0. Articles are shown as
        published, never rewritten by AI.
      </p>
    </div>
  );
}

/** Steps 2 and 3: read for five minutes, then explain without the text. */
export function ExplainSession({
  briefing,
  audience,
  exercise,
  analysisAvailable,
  remaining,
  pro = false,
  emailVerified = true,
}: {
  briefing: Briefing;
  audience: BriefingAudience;
  exercise: Exercise;
  analysisAvailable: boolean;
  remaining: number;
  pro?: boolean;
  emailVerified?: boolean;
}) {
  const [stage, setStage] = useState<'read' | 'explain'>('read');
  const [left, setLeft] = useState(READING_SECONDS);
  useEffect(() => {
    if (stage !== 'read') return;
    const id = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(id);
  }, [stage]);
  useEffect(() => {
    if (stage === 'read' && left === 0) setStage('explain');
  }, [left, stage]);
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [stage]);
  if (stage === 'explain') {
    const listener = audienceLabel(audience);
    const explained: Exercise = {
      ...exercise,
      title: briefing.title,
      prompt: `Explain “${briefing.title}” to ${listener}. No notes.`,
      intro: `The article is hidden now. Explain ${briefing.title} from memory to ${listener}, in one to two minutes.`,
    };
    return (
      <Recorder
        exercise={explained}
        analysisAvailable={analysisAvailable}
        remaining={remaining}
        pro={pro}
        emailVerified={emailVerified}
        prepSeconds={0}
        extraForm={{ briefingId: briefing.id, audience }}
      />
    );
  }
  const progress = 1 - left / READING_SECONDS;
  return (
    <div className="reading-layout">
      <article className="reading-article">
        <div className="practice-breadcrumb">
          <Link href="/explain">Read &amp; explain</Link>
          <span>/</span>
          <span>Reading</span>
        </div>
        <span className="eyebrow">
          READ IT. YOU WILL EXPLAIN IT TO{' '}
          {AUDIENCES.find((a) => a.id === audience)!.short.toUpperCase()}.
        </span>
        <h1>{briefing.title}</h1>
        {briefing.sections.map((s, i) => (
          <section key={i}>
            {s.heading && <h2>{s.heading}</h2>}
            {s.paragraphs.map((p, k) => (
              <p key={k}>{p}</p>
            ))}
          </section>
        ))}
        <footer className="reading-source">
          <BookOpenText size={14} />
          <span>
            Excerpt from{' '}
            <a href={briefing.source.url} target="_blank" rel="noreferrer">
              “{briefing.source.title}” on Wikipedia <ExternalLink size={11} />
            </a>
            , licensed under{' '}
            <a href={briefing.source.licenseUrl} target="_blank" rel="noreferrer">
              {briefing.source.license}
            </a>
            . {briefing.source.note} Retrieved {briefing.source.retrieved}.
          </span>
        </footer>
      </article>
      <aside className="reading-aside">
        <div className="reading-timer" role="timer" aria-live="off">
          <span className="label">TIME TO READ</span>
          <strong>{formatDuration(left)}</strong>
          <div className="reading-progress">
            <i style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
          <p>
            When the time is up the article disappears and you explain it, without notes, to{' '}
            {audienceLabel(audience)}.
          </p>
          <button className="button primary" onClick={() => setStage('explain')}>
            I’m ready to explain
            <ArrowRight size={16} />
          </button>
        </div>
        <div className="reading-tip">
          <span className="label">WHILE YOU READ</span>
          <p>
            Find the one-sentence main idea, two or three points that support it, and one example
            you could use.
          </p>
        </div>
      </aside>
    </div>
  );
}
