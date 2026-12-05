'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  AudioLines,
  Check,
  ChevronDown,
  ChevronUp,
  Clock3,
  Eye,
  Focus,
  Gauge,
  LoaderCircle,
  MessageCircleQuestion,
  Minus,
  Pause,
  PenLine,
  Play,
  ShieldCheck,
  Sparkles,
  Target,
  Trash2,
  WandSparkles,
  X,
} from 'lucide-react';
import type { Exercise } from '@/lib/exercises';
import {
  isReportV2,
  type Coach,
  type ExplainFeedback,
  type Moment,
  type ReportV2,
} from '@/lib/report';
import { comparison, type AttemptComparison, type AttemptMetric } from '@/lib/progress';
import { findRestarts, pauseContext, wordBeforePause } from '@/lib/disfluency';
import { showWord, wording, type Wording } from '@/lib/wording';

const EMPTY_WORDING: Wording = {
  wordCount: 0,
  weak: { count: 0, per100: 0, words: [], idx: new Set() },
  extraPct: 0,
  starts: { sentences: 0, word: null, count: 0, pct: 0, repetitive: false, idx: new Set() },
};
import { formatDuration } from './ui';
import { Vote, VoteProvider } from './vote';

type SessionData = {
  id: string;
  status: string;
  stage: string;
  audioOnly: boolean;
  error: string | null;
  report: unknown;
  createdAt: string;
  expiresAt: string;
};

const STAGES = [
  'Checking your recording',
  'Measuring your voice',
  'Transcribing your response',
  'Building your coaching feedback',
];
const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const MOMENT_ICON: Record<Moment['kind'], typeof AudioLines> = {
  filler_cluster: AudioLines,
  hesitation_pause: Clock3,
  rushing: Gauge,
  flat_voice: AudioLines,
  looked_away: Eye,
  reading_notes: Eye,
};

export function SessionFeedback({
  initial,
  exercise,
  previous,
  pro,
  remaining,
  votes = {},
  previousId = null,
  previousAt = null,
  practiceHref,
}: {
  initial: SessionData;
  exercise: Exercise;
  previous: unknown;
  /** The previous attempt at the same question, for "open your last attempt". */
  previousId?: string | null;
  previousAt?: string | null;
  /** Where "answer it again" goes (own questions live at /practice/q/:id). */
  practiceHref?: string;
  pro: boolean;
  /** Analyses left on the plan; drives the upgrade nudge for free users. */
  remaining: number;
  votes?: Record<string, number>;
}) {
  const [session, setSession] = useState(initial);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [waited, setWaited] = useState(0);
  const media = useRef<HTMLVideoElement & HTMLAudioElement>(null);
  const playerBox = useRef<HTMLElement>(null);
  const [playing, setPlaying] = useState(false);
  const [playTime, setPlayTime] = useState(0);
  const [playerVisible, setPlayerVisible] = useState(true);
  const router = useRouter();
  const hasReport = isReportV2(session.report);
  // Tracks whether the player is on screen, so a small play/pause bar can appear when it isn't (narrow screens).
  useEffect(() => {
    const el = playerBox.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setPlayerVisible(e.isIntersecting), {
      threshold: 0.25,
    });
    io.observe(el);
    return () => io.disconnect();
  }, [hasReport]);
  const pending = ['queued', 'uploading', 'processing'].includes(session.status);
  useEffect(() => {
    if (!pending) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const response = await fetch('/api/sessions/' + initial.id, { cache: 'no-store' });
        if (!response.ok)
          throw new Error('We couldn’t check the analysis status. Refresh the page to try again.');
        const next = await response.json();
        if (!stopped) {
          setSession(next);
          setError('');
          setWaited((n) => n + 3);
          if (['queued', 'uploading', 'processing'].includes(next.status))
            timer = setTimeout(poll, 3000);
          else router.refresh();
        }
      } catch (e) {
        if (!stopped) {
          setError(e instanceof Error ? e.message : 'Connection interrupted.');
          timer = setTimeout(poll, 6000);
        }
      }
    };
    timer = setTimeout(poll, 2000);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [pending, initial.id, router]);
  async function remove() {
    setDeleting(true);
    setError('');
    try {
      const response = await fetch('/api/sessions/' + session.id, { method: 'DELETE' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      router.push('/history');
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Deletion failed.');
      setDeleting(false);
    }
  }
  // No scrolling: on wide screens the player is pinned beside the moments and the transcript, and on narrow
  // screens the mini player bar appears instead of jumping away from what the user was reading.
  const seek = (t: number) => {
    const el = media.current;
    if (!el) return;
    el.currentTime = Math.max(0, t);
    void el.play().catch(() => {});
  };
  const report = isReportV2(session.report) ? session.report : null;
  const legacy = !report && session.report ? (session.report as { transcript?: string }) : null;
  const delta = report ? comparison(report, previous) : null;
  const marks = transcriptMarks(report);
  const words = report ? wording(report) : EMPTY_WORDING;
  const mediaAvailable = new Date(session.expiresAt) > new Date();
  // The content fix is the focus: the focus card carries its title, why and drill, so the content section doesn't repeat them.
  const contentIsFocus =
    !!report?.content &&
    !report.explain &&
    report.focus.source === 'content' &&
    report.focus.key === report.content.topFix.check;
  const again = report?.briefing
    ? {
        href: `/explain?topic=${report.briefing.id}`,
        label: 'Explain it again',
      }
    : { href: practiceHref ?? '/practice/' + exercise.id, label: 'Answer it again' };
  return (
    <VoteProvider sessionId={session.id} votes={votes}>
      <Link className="rec-back" href="/history">
        <ArrowLeft size={15} />
        All sessions
      </Link>
      <div className="report-head">
        <h1 className="rec-title">{report?.briefing ? report.briefing.title : exercise.title}</h1>
        <p>
          {report?.briefing ? 'Read & explain' : exercise.category} ·{' '}
          {new Date(session.createdAt).toLocaleDateString('en-US', {
            month: 'long',
            day: 'numeric',
            year: 'numeric',
          })}
          {report && ' · ' + formatDuration(report.delivery.duration)}
        </p>
      </div>
      {pending ? (
        <div className="analysis-pending">
          <div className="analysis-orbit">
            <AudioLines size={38} strokeWidth={1.1} />
          </div>
          <h2>{session.stage}</h2>
          <p>
            This usually takes about a minute.
            <br />
            You can leave this page. Your feedback will be waiting under Progress.
          </p>
          <div className="analysis-stages">
            {STAGES.map((s, i) => {
              const current = STAGES.indexOf(session.stage);
              return (
                <div key={s} className={i < current ? 'complete' : i === current ? 'active' : ''}>
                  {i < current ? (
                    <Check size={15} />
                  ) : i === current ? (
                    <LoaderCircle className="spin" size={15} />
                  ) : (
                    <span className="stage-dot" />
                  )}
                  {s}
                </div>
              );
            })}
          </div>
          {waited > 90 && (
            <div className="notice">
              This is taking a little longer. Your session is saved. Analysis will continue when the
              processing worker is available.
            </div>
          )}
        </div>
      ) : session.status === 'failed' ? (
        <div className="analysis-pending">
          <Focus size={35} />
          <h2>Let’s give that another try.</h2>
          <p>{session.error || 'We couldn’t complete this analysis. Your credit was returned.'}</p>
          <Link href={'/practice/' + exercise.id} className="button primary small">
            Record a new response
            <ArrowRight size={15} />
          </Link>
        </div>
      ) : report ? (
        <>
          {session.status === 'partial' && (
            <div className="notice">
              <Focus size={18} />
              <p>{report.contentError}</p>
            </div>
          )}
          <FocusCard
            report={report}
            contentFix={contentIsFocus ? report.content!.topFix : null}
            last={
              delta
                ? {
                    title: delta.previousFocus.title,
                    resolved: delta.resolved,
                    id: previousId,
                    at: previousAt,
                  }
                : null
            }
          />
          <ReportNav hasContent={!!(report.content || report.explain)} />
          <section
            className="report-section"
            id="report-delivery"
            aria-labelledby="report-delivery-title"
          >
            <ReportSectionHead
              id="report-delivery-title"
              eyebrow="Delivery"
              title="How you said it"
              hint={
                mediaAvailable
                  ? 'Click a moment or any word in the transcript to hear it.'
                  : undefined
              }
            />
            <div
              className={
                'report-listen' +
                (!mediaAvailable ? ' no-media' : session.audioOnly ? ' audio-only' : '')
              }
            >
              <div className="report-listen-player">
                <section className="panel report-player" ref={playerBox}>
                  {mediaAvailable ? (
                    session.audioOnly ? (
                      <div className="report-audio-player">
                        <AudioLines size={34} strokeWidth={1.2} />
                        <audio
                          ref={media}
                          controls
                          preload="metadata"
                          src={'/api/sessions/' + session.id + '/media'}
                          onPlay={() => setPlaying(true)}
                          onPause={() => setPlaying(false)}
                          onTimeUpdate={(e) => setPlayTime(e.currentTarget.currentTime)}
                        />
                      </div>
                    ) : (
                      <video
                        ref={media}
                        className="playback-video"
                        controls
                        playsInline
                        preload="metadata"
                        src={'/api/sessions/' + session.id + '/media'}
                        onPlay={() => setPlaying(true)}
                        onPause={() => setPlaying(false)}
                        onTimeUpdate={(e) => setPlayTime(e.currentTarget.currentTime)}
                      />
                    )
                  ) : (
                    <p className="expired-note">
                      <ShieldCheck size={17} />
                      The recording was deleted after 24 hours, as promised. The transcript and
                      feedback stay here.
                    </p>
                  )}
                </section>
              </div>
              <div className="report-listen-moments">
                <section className="panel moments-panel">
                  <div className="panel-heading">
                    <h3>Moments to listen to</h3>
                    <Play size={16} />
                  </div>
                  {report.moments.length ? (
                    <ol className="moment-list">
                      {report.moments.map((m) => {
                        const Icon = MOMENT_ICON[m.kind];
                        return (
                          <li key={m.kind + m.start}>
                            <button
                              onClick={() => seek(m.start)}
                              disabled={!mediaAvailable}
                              aria-label={'Play from ' + clock(m.start)}
                            >
                              <span className="moment-time">{clock(m.start)}</span>
                              <Icon size={15} />
                              <span className="moment-text">
                                <strong>{m.title}</strong>
                                <span>{m.detail}</span>
                              </span>
                            </button>
                            <Vote
                              compact
                              target={`moment:${m.kind}:${m.start.toFixed(1)}`}
                              context={{ title: m.title }}
                              label="Was this moment useful?"
                            />
                          </li>
                        );
                      })}
                    </ol>
                  ) : (
                    <p className="quiet-note">No moment stood out. Nice and steady.</p>
                  )}
                </section>
              </div>
            </div>
          </section>
          <section
            className="report-section"
            id="report-transcript"
            aria-labelledby="report-transcript-title"
          >
            <ReportSectionHead
              id="report-transcript-title"
              eyebrow="Transcript"
              title="Your words"
            />
            <section className="panel">
              <div className="panel-heading">
                <h3>Exactly as spoken</h3>
                <span className="tag">VERBATIM</span>
              </div>
              <div className="transcript-content">
                <ul className="transcript-legend" aria-label="What the colors mean">
                  <li>
                    <span className="swatch filler" /> “um” and “uh”
                  </li>
                  <li>
                    <span className="swatch restart" /> a phrase you repeated or restarted
                  </li>
                  <li>
                    <span className="swatch weak" /> a weak word (“just”, “kind of”)
                  </li>
                  {words.starts.repetitive && (
                    <li>
                      <span className="swatch starter" /> a repeated sentence start (“
                      {showWord(words.starts.word!)}”)
                    </li>
                  )}
                  <li>
                    <span className="pause-mark" aria-hidden>
                      <Pause size={10} />
                    </span>{' '}
                    a pause inside a sentence
                  </li>
                </ul>
                <p className="verbatim">
                  {report.words.map((w, i) => (
                    <span key={i}>
                      <button
                        className={
                          'word' +
                          (w.filler ? ' filler' : '') +
                          (marks.restart.has(i) ? ' restart' : '') +
                          (words.weak.idx.has(i) ? ' weak' : '') +
                          (words.starts.idx.has(i) ? ' starter' : '') +
                          (playing && playTime >= w.t0 && playTime < w.t1 + 0.15 ? ' now' : '')
                        }
                        onClick={() => seek(w.t0)}
                        disabled={!mediaAvailable}
                        title={clock(w.t0)}
                      >
                        {w.w}
                      </button>
                      {marks.pauseAfter.has(i) && (
                        <span
                          className="pause-mark"
                          title={`${marks.pauseAfter.get(i)!.toFixed(1)} s pause inside a sentence`}
                        >
                          <Pause size={10} aria-hidden />
                          {marks.pauseAfter.get(i)!.toFixed(1)} s
                        </span>
                      )}{' '}
                    </span>
                  ))}
                </p>
                {(!!report.delivery.fillerWords.length || marks.restartCount > 0) && (
                  <p className="quiet-note">
                    {!!report.delivery.fillerWords.length &&
                      'Filler words: ' +
                        report.delivery.fillerWords.map((f) => `${f.word} (${f.count})`).join(', ')}
                    {!!report.delivery.fillerWords.length && marks.restartCount > 0 && ' · '}
                    {marks.restartCount > 0 && `Restarts: ${marks.restartCount}`}
                  </p>
                )}
                <div className="notice">
                  <ShieldCheck size={16} />
                  <span>
                    {mediaAvailable ? 'Click any word to hear it. ' : ''}Speech recognition can
                    still mishear a few words, and it sometimes drops a repeated word.
                  </span>
                </div>
              </div>
            </section>
          </section>
          <section
            className="report-section"
            id="report-numbers"
            aria-labelledby="report-numbers-title"
          >
            <ReportSectionHead
              id="report-numbers-title"
              eyebrow="Delivery in numbers"
              title={delta ? 'Compared with last time' : 'Your delivery'}
              hint={
                delta
                  ? 'This attempt next to your last attempt at the same question.'
                  : 'Your first attempt at this question. The next one is compared with it.'
              }
            />
            <DeliveryTable
              report={report}
              previousReport={delta && isReportV2(previous) ? previous : null}
              metrics={delta?.metrics ?? null}
              seek={seek}
              mediaAvailable={mediaAvailable}
            />
          </section>
          <section
            className="report-section"
            id="report-content"
            aria-labelledby="report-content-title"
          >
            <ReportSectionHead id="report-content-title" eyebrow="Content" title="What you said" />
            {report.explain && report.briefing ? (
              <ExplainSection feedback={report.explain} briefing={report.briefing} />
            ) : report.content ? (
              <ContentSection
                sessionId={session.id}
                coach={report.content}
                isFocus={contentIsFocus}
                passedBefore={delta?.checksPassed?.previous ?? null}
                changed={delta?.changes ?? []}
              />
            ) : (
              <section className="panel">
                <p className="quiet-note report-unavailable">
                  Content feedback was unavailable for this attempt. Your delivery and transcript
                  are above.
                </p>
              </section>
            )}
          </section>
          <div className="retry-banner">
            <div>
              <h2>
                {report.briefing
                  ? 'Explain it again with this focus'
                  : 'Answer it again with this focus'}
              </h2>
              <p>Work only on “{report.focus.title}”. Your next report shows whether it changed.</p>
            </div>
            <div className="retry-actions">
              {report.briefing && (
                <Link className="text-link" href="/explain">
                  Spin a new topic
                </Link>
              )}
              <Link className="button primary" href={again.href}>
                {again.label}
                <ArrowRight size={16} />
              </Link>
            </div>
          </div>
          {report.content && !report.briefing && session.status === 'completed' && (
            <FollowUpCard sessionId={session.id} initial={report.followUp ?? null} pro={pro} />
          )}
          {!pro && remaining <= 1 && (
            <div className="upgrade-banner report-upgrade">
              <div>
                <strong>
                  {remaining === 0
                    ? 'You’ve finished your free practice.'
                    : 'You have one free try left: answer it again and see what changed.'}
                </strong>
                <span>
                  {' '}
                  Pro gives you every question, 30 analyses a month and your progress over time.
                </span>
              </div>
              <Link className="button primary small" href="/settings#plan">
                Upgrade to Pro · $19.99/mo
              </Link>
            </div>
          )}
          <details className="panel method-panel report-section" id="report-method">
            <summary className="panel-heading">
              <h2>How it’s measured</h2>
              <span className="panel-hint">
                How each number is calculated and what it can’t tell you{' '}
                <ChevronDown size={15} aria-hidden />
              </span>
            </summary>
            <div className="panel-body">
              <h3>Voice and pace</h3>
              <p>{report.delivery.method}</p>
              <h3>Pauses</h3>
              <p>
                A pause is half a second or longer without speech. Pauses between sentences are
                fine; only the ones inside a sentence are listed under How you said it.
              </p>
              {!!report.delivery.pauses.length && (
                <details className="pause-all">
                  <summary>
                    All pauses of half a second or longer ({report.delivery.pauses.length})
                  </summary>
                  <ul>
                    {report.delivery.pauses.map((p) => (
                      <li key={p.start}>
                        {clock(p.start)} · {p.duration.toFixed(1)} s
                        {p.hesitation ? ' · inside a sentence' : ''}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              <h3>Eye contact</h3>
              <p>
                {report.gaze
                  ? report.gaze.reason ||
                    `Estimated on your device from ${report.gaze.validSamples} video frames${report.gaze.calibrated ? ', calibrated while you looked at the camera before recording' : ''}. Only the summary leaves your device; no face measurements are stored.`
                  : 'Not measured for this recording.'}
              </p>
              <h3>Interpretation and limitations</h3>
              <ul>
                {report.limitations.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
              <p>
                Analysis version {report.version}. No overall communication score is calculated.
              </p>
            </div>
          </details>
          {mediaAvailable && (playing || playTime > 0) && !playerVisible && (
            <div className="mini-player" role="group" aria-label="Recording playback">
              <button
                type="button"
                className="mini-player-toggle"
                onClick={() =>
                  playing ? media.current?.pause() : void media.current?.play().catch(() => {})
                }
                aria-label={playing ? 'Pause recording' : 'Play recording'}
              >
                {playing ? <Pause size={16} /> : <Play size={16} />}
              </button>
              <span className="mini-player-time">{clock(playTime)}</span>
              <button
                type="button"
                className="mini-player-jump"
                onClick={() =>
                  playerBox.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
                }
              >
                {session.audioOnly ? 'Show player' : 'Show video'}
              </button>
            </div>
          )}
        </>
      ) : legacy ? (
        <section className="panel">
          <div className="notice">
            <ShieldCheck size={16} />
            <span>
              This report was created with an earlier version of the analysis. Record a new attempt
              to get the current feedback.
            </span>
          </div>
          {legacy.transcript && <p className="transcript-content">{legacy.transcript}</p>}
        </section>
      ) : null}
      {error && (
        <div className="error-message" role="alert">
          {error}
        </div>
      )}
      {!pending && (
        <div className="delete-session">
          {confirm ? (
            <>
              <span>Delete this recording, transcript, and feedback? This cannot be undone.</span>
              <button className="button danger small" onClick={remove} disabled={deleting}>
                {deleting ? 'Deleting…' : 'Delete permanently'}
              </button>
              <button className="button ghost small" onClick={() => setConfirm(false)}>
                Keep session
              </button>
            </>
          ) : (
            <button className="button ghost small" onClick={() => setConfirm(true)}>
              <Trash2 size={13} />
              Delete this session
            </button>
          )}
        </div>
      )}
    </VoteProvider>
  );
}

const SECTIONS = [
  { id: 'report-delivery', label: 'Delivery' },
  { id: 'report-transcript', label: 'Transcript' },
  { id: 'report-numbers', label: 'Numbers' },
  { id: 'report-content', label: 'Content' },
  { id: 'report-method', label: 'How it’s measured' },
] as const;

/**
 * One page instead of tabs: this bar stays at the top while scrolling, shows how much the report covers and
 * highlights the section in view. "How it's measured" is closed by default and opens when picked here.
 */
function ReportNav({ hasContent }: { hasContent: boolean }) {
  const [active, setActive] = useState<string>(SECTIONS[0].id);
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const els = SECTIONS.map((s) => document.getElementById(s.id)).filter(
      (e): e is HTMLElement => !!e,
    );
    const update = () => {
      // The last section whose top has passed a line a little below the bar is the one being read.
      const line = 150;
      let current: string = SECTIONS[0].id;
      for (const el of els) if (el.getBoundingClientRect().top <= line) current = el.id;
      const atBottom = innerHeight + scrollY >= document.documentElement.scrollHeight - 4;
      setActive(atBottom ? (els[els.length - 1]?.id ?? current) : current);
    };
    update();
    addEventListener('scroll', update, { passive: true });
    addEventListener('resize', update);
    return () => {
      removeEventListener('scroll', update);
      removeEventListener('resize', update);
    };
  }, []);
  return (
    <nav className="report-nav" aria-label="Report sections">
      <ol>
        {SECTIONS.map((s) => (
          <li key={s.id}>
            <a
              href={'#' + s.id}
              aria-current={active === s.id ? 'true' : undefined}
              className={active === s.id ? 'active' : ''}
              onClick={(e) => {
                const el = document.getElementById(s.id);
                if (!el) return;
                e.preventDefault();
                if (el instanceof HTMLDetailsElement) el.open = true;
                el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                history.replaceState(null, '', '#' + s.id);
              }}
            >
              {s.label}
              {s.id === 'report-content' && !hasContent && (
                <span className="report-nav-note"> (unavailable)</span>
              )}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

function ReportSectionHead({
  id,
  eyebrow,
  title,
  hint,
}: {
  id: string;
  eyebrow: string;
  title: string;
  hint?: string;
}) {
  return (
    <div className="report-section-head">
      <span className="eyebrow">{eyebrow}</span>
      <h2 id={id}>{title}</h2>
      {hint && <p>{hint}</p>}
    </div>
  );
}

/** "What an interviewer might ask next": one follow-up grounded in a quote from the answer (Yoodli-style realism, offline). */
function FollowUpCard({
  sessionId,
  initial,
  pro,
}: {
  sessionId: string;
  initial: NonNullable<ReportV2['followUp']> | null;
  pro: boolean;
}) {
  const [followUp, setFollowUp] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  async function load() {
    setBusy(true);
    setErr('');
    try {
      const r = await fetch(`/api/sessions/${sessionId}/follow-up`, { method: 'POST' });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error);
      setFollowUp(data.followUp);
    } catch (e) {
      setErr(e instanceof Error && e.message ? e.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="follow-up">
      <div className="follow-up-head">
        <MessageCircleQuestion size={20} />
        <div>
          <h2>What an interviewer might ask next</h2>
          <p>
            Real interviews don’t stop at your first answer. Practice the follow-up they’re most
            likely to ask.
          </p>
        </div>
      </div>
      {followUp ? (
        <div className="follow-up-body">
          <p className="follow-up-q">“{followUp.question}”</p>
          <p className="follow-up-basis">
            Because you said: <q>{followUp.basis}</q>
          </p>
          {followUp.why && <p className="quiet-note">{followUp.why}</p>}
          <div className="follow-up-actions">
            {pro && followUp.questionId ? (
              <Link className="button secondary" href={'/practice/q/' + followUp.questionId}>
                Practice this follow-up <ArrowRight size={16} />
              </Link>
            ) : !pro ? (
              <Link className="button secondary" href="/settings?upgrade=question#plan">
                Practice follow-ups with Pro <ArrowRight size={16} />
              </Link>
            ) : null}
            <Vote
              target="follow_up"
              context={{ title: followUp.question.slice(0, 200) }}
              label="Is this a realistic follow-up?"
            />
          </div>
        </div>
      ) : (
        <div className="follow-up-actions">
          <button className="button secondary" onClick={load} disabled={busy}>
            {busy ? (
              <>
                <LoaderCircle className="spin" size={16} /> Thinking like an interviewer…
              </>
            ) : (
              'Show me the follow-up'
            )}
          </button>
          {err && <span className="error-message inline">{err}</span>}
        </div>
      )}
    </section>
  );
}

/**
 * What to work on, why, and the exercise. No action button here: "Answer it again" sits at the end of the report,
 * so the page doesn't look finished after the first block.
 */
function FocusCard({
  report,
  contentFix,
  last,
}: {
  report: ReportV2;
  contentFix: Coach['topFix'] | null;
  /** Last attempt at the same question: its focus and whether this attempt fixed it. */
  last: { title: string; resolved: boolean | null; id: string | null; at: string | null } | null;
}) {
  const f = report.focus;
  return (
    <section className="focus-card">
      <div className="focus-card-body">
        {last && (
          <p className="focus-last">
            <span>
              Last time’s focus
              {last.at
                ? ` (${new Date(last.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })})`
                : ''}
              : <strong>{last.title}</strong>
            </span>
            {last.resolved === true ? (
              <span className="resolved yes">
                <Check size={13} /> Improved
              </span>
            ) : last.resolved === false ? (
              <span className="resolved no">Not yet</span>
            ) : null}
            {last.id && (
              <Link className="text-link" href={'/sessions/' + last.id}>
                See that report <ArrowUpRight size={13} />
              </Link>
            )}
          </p>
        )}
        <span className="next-label">
          <Target size={15} /> Your one thing to work on
        </span>
        <h2>{f.title}</h2>
        {contentFix?.whatToChange && <p className="focus-what">{contentFix.whatToChange}</p>}
        <p className="focus-why">{f.why}</p>
        <div className="focus-drill">
          <strong>Try this:</strong> {f.drill}
        </div>
        <div className="focus-actions">
          <Vote
            target={'focus:' + f.key}
            context={{ title: f.title, source: f.source }}
            label="Is this the right focus?"
          />
        </div>
      </div>
      {f.metric && (
        <div className="focus-metric">
          <strong>{f.metric.value}</strong>
          <span>{f.metric.unit}</span>
        </div>
      )}
    </section>
  );
}

/** Restarts (stored on new reports, found by the same rule on older ones) and where the mid-sentence pauses fall. */
function transcriptMarks(report: ReportV2 | null) {
  const restart = new Set<number>();
  const pauseAfter = new Map<number, number>();
  if (!report) return { restart, pauseAfter, restartCount: 0 };
  const stored = report.delivery.restartCount !== undefined;
  const ranges = stored ? [] : findRestarts(report.words);
  if (stored) report.words.forEach((w, i) => w.restart && restart.add(i));
  else for (const [a, b] of ranges) for (let k = a; k <= b; k++) restart.add(k);
  for (const p of report.delivery.pauses) {
    if (!p.hesitation) continue;
    const i = wordBeforePause(report.words, p.start);
    if (i >= 0) pauseAfter.set(i, p.duration);
  }
  return {
    restart,
    pauseAfter,
    restartCount: stored ? report.delivery.restartCount! : ranges.length,
  };
}

/** Mid-sentence pauses with the words around them; pauses between sentences are only counted (they are fine). */
function PauseList({
  report,
  seek,
  mediaAvailable,
}: {
  report: ReportV2;
  seek: (t: number) => void;
  mediaAvailable: boolean;
}) {
  const pauses = report.delivery.pauses;
  const inside = pauses.filter((p) => p.hesitation);
  const between = pauses.length - inside.length;
  const words = (ws: ReportV2['words']) =>
    ws.map((w, i) => (
      <span key={i} className={w.filler ? 'filler' : undefined}>
        {i ? ' ' : ''}
        {w.w}
      </span>
    ));
  return (
    <section className="panel pause-panel">
      <div className="panel-heading">
        <h3>Pauses inside a sentence</h3>
        <span className="panel-hint">
          {inside.length} of {pauses.length} {pauses.length === 1 ? 'pause' : 'pauses'}
        </span>
      </div>
      <div className="pause-panel-body">
        {inside.length ? (
          <ul className="pause-list">
            {inside.map((p) => {
              const c = pauseContext(report.words, p);
              return (
                <li key={p.start}>
                  <button
                    type="button"
                    onClick={() => seek(Math.max(0, p.start - 2))}
                    disabled={!mediaAvailable}
                  >
                    <span className="pause-time">
                      {clock(p.start)} · {p.duration.toFixed(1)} s
                    </span>
                    <span className="pause-snippet">
                      {c.cutBefore && '… '}
                      {words(c.before)}
                      <span
                        className="pause-mark"
                        aria-label={`${p.duration.toFixed(1)} second pause`}
                      >
                        <Pause size={10} aria-hidden />
                        {p.duration.toFixed(1)} s
                      </span>
                      {words(c.after)}
                      {c.cutAfter && ' …'}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="quiet-note">No pauses inside a sentence.</p>
        )}
        <p className="quiet-note">
          {between
            ? `${between} ${between === 1 ? 'pause' : 'pauses'} of half a second or longer between sentences. Pausing between sentences sounds confident, so ${between === 1 ? 'it is' : 'these are'} fine.`
            : 'No pauses of half a second or longer between sentences.'}
        </p>
      </div>
    </section>
  );
}

type Tone = 'good' | 'neutral' | 'attention';
type DeliveryCard = {
  label: string;
  meaning: string;
  tone: Tone;
  detail: string;
  compare?: string;
};

/**
 * Delivery numbers led by what they mean in practice ("About your usual"), with the technical value underneath.
 * Thresholds are the ones the analysis uses to pick a focus (analysis/delivery.ts); voice variety is only ever judged
 * against the speaker's own recordings.
 */
function deliveryCards(report: ReportV2, previous: AttemptMetric[] | null): DeliveryCard[] {
  const d = report.delivery;
  const b = d.baseline;
  const gaze = report.gaze && !report.gaze.reason ? report.gaze : null;
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const pace: DeliveryCard = b?.wpm
    ? d.wpm > 1.15 * b.wpm
      ? { label: 'Pace', meaning: 'Faster than usual', tone: 'attention', detail: '' }
      : d.wpm < 0.85 * b.wpm
        ? { label: 'Pace', meaning: 'Slower than usual', tone: 'neutral', detail: '' }
        : { label: 'Pace', meaning: 'Your usual pace', tone: 'good', detail: '' }
    : d.wpm >= 185
      ? { label: 'Pace', meaning: 'Fast', tone: 'attention', detail: '' }
      : d.wpm >= 170
        ? { label: 'Pace', meaning: 'On the quick side', tone: 'neutral', detail: '' }
        : d.wpm >= 110
          ? { label: 'Pace', meaning: 'Easy to follow', tone: 'good', detail: '' }
          : { label: 'Pace', meaning: 'Slow and deliberate', tone: 'neutral', detail: '' };
  pace.detail =
    `${d.wpm} words per minute` + (b?.wpm ? ` · usually about ${Math.round(b.wpm)}` : '');
  const fillers: DeliveryCard = {
    label: 'Filler words',
    ...(d.fillerCount === 0
      ? { meaning: 'No “um” or “uh”', tone: 'good' as const }
      : d.fillersPerMin < 3
        ? { meaning: 'A few, barely noticeable', tone: 'good' as const }
        : d.fillersPerMin < 6
          ? { meaning: 'Noticeable', tone: 'neutral' as const }
          : { meaning: 'Frequent', tone: 'attention' as const }),
    detail:
      `${plural(d.fillerCount, 'filler', 'fillers')} · ${d.fillersPerMin} a minute` +
      (b?.fillersPerMin != null ? ` · usually ${b.fillersPerMin}` : '') +
      (d.restartCount ? ` · ${plural(d.restartCount, 'restart', 'restarts')}` : ''),
  };
  // Voice variety is only judged against the speaker's own voice: the usual level once there is one, otherwise last time.
  const lastPitch = previous?.find((m) => m.label === 'Voice variety')?.previous ?? null;
  const ref = b?.pitchSd
    ? { value: b.pitchSd, usual: true }
    : lastPitch
      ? { value: lastPitch, usual: false }
      : null;
  const than = ref?.usual ? 'usual' : 'last time';
  const ratio = d.pitchSd != null && ref ? d.pitchSd / ref.value : null;
  const voice: DeliveryCard =
    d.pitchSd == null
      ? {
          label: 'Voice variety',
          meaning: 'Not measured',
          tone: 'neutral',
          detail: 'Not enough voiced speech to measure.',
        }
      : {
          label: 'Voice variety',
          ...(ratio == null
            ? { meaning: 'Your starting point', tone: 'neutral' as const }
            : ratio < 0.78
              ? { meaning: `Flatter than ${than}`, tone: 'attention' as const }
              : ratio > 1.15
                ? { meaning: `More expressive than ${than}`, tone: 'good' as const }
                : {
                    meaning: ref?.usual ? 'About your usual' : 'About the same as last time',
                    tone: 'good' as const,
                  }),
          detail:
            ratio == null
              ? `How much your voice rises and falls (${d.pitchSd.toFixed(1)} semitones). Later recordings are compared with this.`
              : `How much your voice rises and falls: ${d.pitchSd.toFixed(1)} semitones` +
                (ref?.usual ? `, usually ${ref.value.toFixed(1)}.` : '.'),
        };
  const pauses: DeliveryCard = {
    label: 'Pauses',
    ...(d.hesitationCount === 0
      ? { meaning: 'No pauses mid-sentence', tone: 'good' as const }
      : d.hesitationCount < 3
        ? {
            meaning: 'A few mid-sentence pauses',
            tone: 'neutral' as const,
          }
        : { meaning: 'Several pauses mid-sentence', tone: 'attention' as const }),
    detail: `${d.hesitationCount} inside a sentence · ${d.pauses.length} in total${d.pauses.length ? ` · longest ${d.longestPause.toFixed(1)} s` : ''}`,
  };
  const cards = [pace, fillers, voice, pauses];
  if (gaze) {
    const share = Math.round((1 - gaze.awayShare - gaze.downShare) * 100);
    cards.push({
      label: 'Eye contact',
      ...(share >= 80
        ? { meaning: 'Steady', tone: 'good' as const }
        : share >= 60
          ? { meaning: 'Mostly at the screen', tone: 'neutral' as const }
          : { meaning: 'Often looking away', tone: 'attention' as const }),
      detail: `${share}% looking at the screen · down ${Math.round(gaze.downShare * 100)}% · away ${Math.round(gaze.awayShare * 100)}%`,
    });
  }
  return cards;
}

type Row = {
  label: string;
  value: (r: ReportV2) => number | null;
  format: (v: number, r: ReportV2) => string;
  /** Plain-language reading of the value; delivery rows take it from deliveryCards. */
  meaning?: (v: number, r: ReportV2) => string;
  /** How a difference is written: "+0.6", "+8 pp", "+12 wpm". */
  diff: (d: number) => string;
  better: 'lower' | 'higher' | null;
  /** Smallest difference worth coloring, next to the 10% rule (word counts in short answers jump around). */
  minDiff?: number;
  /** True when the two attempts read the same even if the numbers differ (both "Varied"). */
  same?: (now: ReportV2, was: ReportV2) => boolean;
};
const signed = (d: number, digits = 0) => (d > 0 ? '+' : '−') + Math.abs(d).toFixed(digits);
const eyeShare = (r: ReportV2) =>
  r.gaze && !r.gaze.reason ? Math.round((1 - r.gaze.awayShare - r.gaze.downShare) * 100) : null;
const ROWS: Row[] = [
  {
    label: 'Pace',
    value: (r) => r.delivery.wpm,
    format: (v) => `${v} wpm`,
    diff: (d) => signed(d) + ' wpm',
    better: null,
  },
  {
    label: 'Filler words',
    value: (r) => r.delivery.fillersPerMin,
    format: (v) => `${v}/min`,
    diff: (d) => signed(d, 1),
    better: 'lower',
  },
  {
    label: 'Voice variety',
    value: (r) => r.delivery.pitchSd,
    format: (v) => `${v.toFixed(1)} st`,
    diff: (d) => signed(d, 1),
    better: 'higher',
  },
  {
    label: 'Pauses',
    value: (r) => r.delivery.hesitationCount,
    format: (v) => String(v),
    diff: (d) => signed(d),
    better: 'lower',
  },
  {
    label: 'Weak words',
    value: (r) => wording(r).weak.per100,
    format: (v) => `${v}/100 words`,
    meaning: (v, r) =>
      wording(r).weak.count === 0
        ? 'None'
        : v < 2
          ? 'A few, that’s fine'
          : v < 4
            ? 'Noticeable'
            : 'Frequent',
    diff: (d) => signed(d, 1),
    better: 'lower',
    minDiff: 0.5,
  },
  {
    label: 'Extra words',
    value: (r) => wording(r).extraPct,
    format: (v) => `${v}%`,
    meaning: (v) =>
      v < 5
        ? 'Tight and direct'
        : v < 10
          ? 'Mostly to the point'
          : v < 15
            ? 'Some wordiness'
            : 'Wordy',
    diff: (d) => signed(d) + ' pp',
    better: 'lower',
    minDiff: 3,
  },
  {
    label: 'Sentence starts',
    value: (r) => (wording(r).starts.sentences >= 4 ? wording(r).starts.pct : null),
    format: (v, r) =>
      wording(r).starts.repetitive ? `${v}% “${showWord(wording(r).starts.word!)}”` : 'Varied',
    meaning: (v, r) =>
      wording(r).starts.repetitive
        ? `${v}% of sentences start with “${showWord(wording(r).starts.word!)}”`
        : 'No opening word repeats much',
    diff: (d) => signed(d) + ' pp',
    better: 'lower',
    minDiff: 10,
    same: (a, b) => !wording(a).starts.repetitive && !wording(b).starts.repetitive,
  },
  {
    label: 'Eye contact',
    value: eyeShare,
    format: (v) => `${v}%`,
    diff: (d) => signed(d) + ' pp',
    better: 'higher',
  },
];

/** What each delivery measure is, in plain words, with the details the table leaves out. */
function explain(r: ReportV2): [string, string][] {
  const d = r.delivery;
  const b = d.baseline;
  const out: [string, string][] = [
    [
      'Pace',
      `Words per minute over the whole answer, pauses included${d.wpmSpeaking ? ` (${d.wpmSpeaking} while actually speaking)` : ''}.` +
        (b?.wpm
          ? ` Your usual is about ${Math.round(b.wpm)}.`
          : ' There is no single right pace; easy to follow is the goal.'),
    ],
    [
      'Filler words',
      `“Um”, “uh” and similar sounds counted in the transcript: ${d.fillerCount} in total` +
        (d.fillerWords.length
          ? ` (${d.fillerWords.map((f) => `${f.word} ${f.count}`).join(', ')})`
          : '') +
        (d.restartCount
          ? `, plus ${d.restartCount} restarted ${d.restartCount === 1 ? 'phrase' : 'phrases'}.`
          : '.'),
    ],
    [
      'Voice variety',
      'How much your voice rises and falls, in semitones (st). A flatter voice is harder to listen to. It is only compared with your own recordings, never with other people.',
    ],
    [
      'Pauses',
      `Pauses of half a second or longer inside a sentence. Pauses between sentences are fine and not counted here. ${d.pauses.length} pauses in total${d.pauses.length ? `, the longest ${d.longestPause.toFixed(1)} s` : ''}.`,
    ],
  ];
  const w = wording(r);
  out.push(
    [
      'Weak words',
      `Words that soften what you say, like “just”, “actually”, “kind of” and “I think”. A few are natural; many make an answer sound unsure. ` +
        (w.weak.words.length
          ? `This time: ${w.weak.words.map((x) => `${showWord(x.word)} ${x.count}`).join(', ')}.`
          : 'None this time.'),
    ],
    [
      'Extra words',
      'The share of words that add nothing: filler words, weak words and phrases you restarted. Lower is more concise.',
    ],
    [
      'Sentence starts',
      w.starts.sentences >= 4
        ? `How often your sentences open with the same word. ${w.starts.count} of your ${w.starts.sentences} sentences start with “${showWord(w.starts.word ?? '')}”.${w.starts.repetitive ? ' Varying the openings makes an answer easier to listen to.' : ''}`
        : 'How often your sentences open with the same word. Measured once an answer has four sentences or more.',
    ],
  );
  if (r.gaze && !r.gaze.reason)
    out.push([
      'Eye contact',
      `Share of the time you looked at the screen, estimated on your device. You looked down ${Math.round(r.gaze.downShare * 100)}% and away ${Math.round(r.gaze.awayShare * 100)}% of the time.`,
    ]);
  return out;
}

/**
 * Delivery in numbers: the value and what it means this time, last time's value and the change. Explanations of each
 * measure and the list of mid-sentence pauses are under "Detailed analysis".
 */
function DeliveryTable({
  report,
  previousReport,
  metrics,
  seek,
  mediaAvailable,
}: {
  report: ReportV2;
  previousReport: ReportV2 | null;
  metrics: AttemptMetric[] | null;
  seek: (t: number) => void;
  mediaAvailable: boolean;
}) {
  const [open, setOpen] = useState(false);
  const cards = deliveryCards(report, metrics);
  const rows = ROWS.filter(
    (r) => r.value(report) != null || (previousReport && r.value(previousReport) != null),
  );
  return (
    <div className="delivery-table-wrap">
      <table className={'delivery-table' + (previousReport ? ' compare' : '')}>
        <thead>
          <tr>
            <th scope="col">Metric</th>
            <th scope="col">This time</th>
            {previousReport && <th scope="col">Last time</th>}
            {previousReport && <th scope="col">Change</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const now = r.value(report);
            const was = previousReport ? r.value(previousReport) : null;
            const meaning =
              now != null && r.meaning
                ? r.meaning(now, report)
                : cards.find((c) => c.label === r.label)?.meaning;
            let change: { text: string; tone: string } | null = null;
            if (now != null && was != null) {
              const d = Math.round((now - was) * 10) / 10;
              // under 10% reads as no change: one recording to the next varies that much on its own
              const small =
                Math.abs(d) < 0.1 * Math.max(Math.abs(now), Math.abs(was)) ||
                Math.abs(d) < (r.minDiff ?? 0);
              change =
                d === 0 || (previousReport && r.same?.(report, previousReport))
                  ? { text: '—', tone: '' }
                  : {
                      text: r.diff(d),
                      tone:
                        small || !r.better
                          ? ''
                          : (r.better === 'lower' ? d < 0 : d > 0)
                            ? 'better'
                            : 'worse',
                    };
            }
            return (
              <tr key={r.label}>
                <th scope="row">{r.label}</th>
                <td>
                  <strong>{now == null ? '—' : r.format(now, report)}</strong>
                  {meaning && now != null && <span>{meaning}</span>}
                </td>
                {previousReport && (
                  <td className="was">
                    {was == null || !previousReport ? '—' : r.format(was, previousReport)}
                  </td>
                )}
                {previousReport && (
                  <td className={'chg ' + (change?.tone ?? '')}>{change?.text ?? '—'}</td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
      <button
        type="button"
        className="delivery-more"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        Detailed analysis{' '}
        {open ? <ChevronUp size={15} aria-hidden /> : <ChevronDown size={15} aria-hidden />}
      </button>
      {open && (
        <div className="delivery-details">
          <dl>
            {explain(report).map(([label, text]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{text}</dd>
              </div>
            ))}
          </dl>
          <PauseList report={report} seek={seek} mediaAvailable={mediaAvailable} />
        </div>
      )}
    </div>
  );
}

function ContentSection({
  sessionId,
  coach,
  isFocus,
  passedBefore = null,
  changed = [],
}: {
  sessionId: string;
  coach: Coach;
  isFocus: boolean;
  /** Checks passed on the last attempt at this question, and the ones that moved into or out of "fail". */
  passedBefore?: number | null;
  changed?: AttemptComparison['changes'];
}) {
  const fix = coach.topFix;
  const [answers, setAnswers] = useState<string[]>(coach.factQuestions.map(() => ''));
  const [personal, setPersonal] = useState(coach.personalRewrite);
  const [showFacts, setShowFacts] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  async function rewrite() {
    setBusy(true);
    setErr('');
    try {
      const r = await fetch('/api/sessions/' + sessionId + '/rewrite', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ answers }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error);
      setPersonal(data.personalRewrite);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'The rewrite failed.');
    } finally {
      setBusy(false);
    }
  }
  const applicable = coach.checks.filter((c) => c.status !== 'not_applicable');
  const passed = applicable.filter((c) => c.status === 'pass' || c.status === 'partial').length;
  const flips = new Map(changed.map((c) => [c.label, c.better]));
  const fixHeading =
    fix.check === 'polish' ? 'A content refinement' : 'The most important content fix';
  // When the fix is the focus, its title, why and drill are already in the focus card: only the rewrite stays here.
  const hasRewrite = !!personal || !!fix.rewrite || coach.factQuestions.length > 0;
  return (
    <>
      {coach.summary && <p className="report-lead">{coach.summary}</p>}
      <div className="checklist-wide">
        <section className="panel">
          <div className="panel-heading">
            <h3>Content checklist</h3>
            <span className="panel-hint">
              {passed} of {applicable.length} passed
              {passedBefore != null &&
                (passedBefore === passed
                  ? ' · same as last time'
                  : ` · ${passed > passedBefore ? 'up' : 'down'} from ${passedBefore}`)}
              {' · '}tap a line for details
            </span>
          </div>
          <ul className="check-list">
            {coach.checks
              .filter((c) => c.status !== 'not_applicable')
              .map((c) => (
                <li key={c.check} className={c.status}>
                  {c.status === 'pass' ? (
                    <Check size={14} aria-label="Passed" />
                  ) : c.status === 'partial' ? (
                    <Minus size={14} aria-label="Could be stronger" />
                  ) : (
                    <X size={14} aria-label="Missing" />
                  )}
                  <details>
                    <summary>
                      <span>
                        {c.label}
                        {c.status === 'partial' && (
                          <span className="check-level">could be stronger</span>
                        )}
                        {flips.get(c.label) === true && (
                          <span className="check-change better">new</span>
                        )}
                        {flips.get(c.label) === false && (
                          <span className="check-change worse">slipped</span>
                        )}
                      </span>
                    </summary>
                    <p>{c.note}</p>
                    {c.evidence && <blockquote>“{c.evidence}”</blockquote>}
                    <Vote
                      target={'check:' + c.check}
                      context={{ title: c.label, status: c.status }}
                      label="Is this right?"
                    />
                  </details>
                </li>
              ))}
          </ul>
        </section>
      </div>
      <div className="content-stack">
        {(!isFocus || hasRewrite) && (
          <section className="panel recommendations">
            <div className="panel-heading">
              <h3>{isFocus ? 'A stronger version of your answer' : fixHeading}</h3>
              <WandSparkles size={17} />
            </div>
            <div className="top-fix">
              {!isFocus && (
                <>
                  <h4>{fix.title}</h4>
                  <p>{fix.whatToChange}</p>
                  <p className="quiet-note">{fix.whyItMatters}</p>
                  <div className="focus-drill">
                    <strong>30-second drill:</strong> {fix.drill}
                  </div>
                </>
              )}
              {personal ? (
                <div className="rewrite-box personal">
                  <span className="rewrite-label">Your answer, improved with your facts</span>
                  <p>{personal.rewrite}</p>
                  <Vote target="rewrite:personal" label="Is this rewrite useful?" />
                </div>
              ) : (
                fix.rewrite && (
                  <div
                    className={
                      'rewrite-box ' +
                      (fix.rewriteKind === 'your_answer_improved' ? 'personal' : 'example')
                    }
                  >
                    <span className="rewrite-label">
                      {fix.rewriteKind === 'your_answer_improved'
                        ? 'Your answer, improved'
                        : 'Example structure: fill it with your real story'}
                    </span>
                    <p>{fix.rewrite}</p>
                    {fix.rewriteKind === 'example_structure' && (
                      <p className="quiet-note">
                        This version includes details you didn’t say, so treat it as a template.
                        Never claim something you didn’t do.
                      </p>
                    )}
                    <Vote target={'rewrite:' + fix.rewriteKind} label="Is this rewrite useful?" />
                  </div>
                )
              )}
              {!personal && coach.factQuestions.length > 0 && !showFacts && (
                <div className="personalize">
                  <button
                    type="button"
                    className="button secondary small"
                    onClick={() => setShowFacts(true)}
                  >
                    <PenLine size={15} /> Use my real details
                  </button>
                  <span>
                    This version fills gaps with made-up details. Answer a few short questions and
                    we’ll rewrite it with yours.
                  </span>
                </div>
              )}
              {!personal && coach.factQuestions.length > 0 && showFacts && (
                <div className="fact-questions">
                  <span className="rewrite-label">
                    Add the missing facts and we’ll rewrite it with them
                  </span>
                  {coach.factQuestions.map((q, i) => (
                    <label key={q}>
                      {q}
                      <input
                        value={answers[i]}
                        maxLength={400}
                        onChange={(e) =>
                          setAnswers((a) => a.map((v, k) => (k === i ? e.target.value : v)))
                        }
                      />
                    </label>
                  ))}
                  <button
                    className="button small"
                    onClick={rewrite}
                    disabled={busy || !answers.some((a) => a.trim())}
                  >
                    {busy ? 'Rewriting…' : 'Rewrite with my facts'}
                  </button>
                  {err && <p className="error-message">{err}</p>}
                </div>
              )}
            </div>
          </section>
        )}
        {!!coach.strengths.length && (
          <section className="panel">
            <div className="panel-heading">
              <h3>Keep doing this</h3>
              <Check size={16} />
            </div>
            <div className="strength-grid">
              {coach.strengths.map((s) => (
                <div className="strength" key={s.title}>
                  <strong>{s.title}</strong>
                  <blockquote>“{s.evidence}”</blockquote>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </>
  );
}

const KP_ICON = { covered: Check, partial: Minus, missed: X } as const;

function ExplainSection({
  feedback: f,
  briefing,
}: {
  feedback: ExplainFeedback;
  briefing: NonNullable<ReportV2['briefing']>;
}) {
  const covered = f.keyPoints.filter((k) => k.status === 'covered').length;
  return (
    <div className="report-columns">
      <section className="panel recommendations">
        <div className="panel-heading">
          <h3>What you got from the reading</h3>
          <Sparkles size={17} />
        </div>
        <div className="top-fix">
          <div className={'main-idea ' + f.mainIdea.status}>
            <span className="rewrite-label">Main idea: {f.mainIdea.status}</span>
            <p>{f.mainIdea.note}</p>
            {f.mainIdea.evidence && <blockquote>“{f.mainIdea.evidence}”</blockquote>}
            <Vote
              target="main_idea"
              context={{ status: f.mainIdea.status }}
              label="Is this right?"
            />
          </div>
          <h4>
            Key ideas covered: {covered} of {f.keyPoints.length}
          </h4>
          <ul className="check-list key-points">
            {f.keyPoints.map((k) => {
              const Icon = KP_ICON[k.status];
              return (
                <li
                  key={k.id}
                  className={
                    k.status === 'covered'
                      ? 'pass'
                      : k.status === 'missed'
                        ? 'fail'
                        : 'not_applicable'
                  }
                >
                  <Icon size={14} />
                  <div>
                    <span>{k.point}</span>
                    {k.evidence && <blockquote>“{k.evidence}”</blockquote>}
                  </div>
                </li>
              );
            })}
          </ul>
          {f.inaccuracies.length > 0 ? (
            <div className="inaccuracies">
              <h4>Check these against the article</h4>
              {f.inaccuracies.map((i, n) => (
                <div className="inaccuracy" key={i.said}>
                  <p>
                    <strong>You said:</strong> “{i.said}”
                  </p>
                  <p>{i.issue}</p>
                  {i.sourceQuote && (
                    <p className="quiet-note">
                      <strong>The article says:</strong> “{i.sourceQuote}”
                    </p>
                  )}
                  <Vote
                    target={'inaccuracy:' + n}
                    context={{ title: i.said.slice(0, 200) }}
                    label="Is this right?"
                  />
                </div>
              ))}
            </div>
          ) : (
            <p className="quiet-note">Nothing you said contradicted the article.</p>
          )}
          <p className="reread-link">
            <a className="text-link" href={briefing.sourceUrl} target="_blank" rel="noreferrer">
              Reread the article on Wikipedia <ArrowUpRight size={13} />
            </a>
          </p>
        </div>
      </section>
      <div className="report-aside">
        <section className="panel">
          <div className="panel-heading">
            <h3>Your explanation</h3>
            <span className="panel-hint">Tap a line for details</span>
          </div>
          <ul className="check-list">
            {f.checks.map((c) => (
              <li key={c.check} className={c.status}>
                {c.status === 'pass' ? <Check size={14} /> : <X size={14} />}
                <details>
                  <summary>{c.label}</summary>
                  <p>{c.note}</p>
                  {c.evidence && <blockquote>“{c.evidence}”</blockquote>}
                  <Vote
                    target={'explain_check:' + c.check}
                    context={{ title: c.label, status: c.status }}
                    label="Is this right?"
                  />
                </details>
              </li>
            ))}
          </ul>
        </section>
        {!!f.strengths.length && (
          <section className="panel">
            <div className="panel-heading">
              <h3>Keep doing this</h3>
              <Check size={16} />
            </div>
            {f.strengths.map((s) => (
              <div className="strength" key={s.title}>
                <strong>{s.title}</strong>
                <blockquote>“{s.evidence}”</blockquote>
              </div>
            ))}
          </section>
        )}
      </div>
    </div>
  );
}
