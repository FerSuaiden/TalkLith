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
  Clock3,
  Eye,
  Focus,
  Gauge,
  LoaderCircle,
  Minus,
  Play,
  RotateCcw,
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
import { comparison } from '@/lib/progress';
import { formatDuration } from './ui';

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
}: {
  initial: SessionData;
  exercise: Exercise;
  previous: unknown;
  pro: boolean;
  votes?: Record<string, number>;
}) {
  const [session, setSession] = useState(initial);
  const [tab, setTab] = useState('Feedback');
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [waited, setWaited] = useState(0);
  const media = useRef<HTMLVideoElement & HTMLAudioElement>(null);
  const router = useRouter();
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
  const seek = (t: number) => {
    const el = media.current;
    if (!el) return;
    el.currentTime = Math.max(0, t);
    void el.play().catch(() => {});
    el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };
  const report = isReportV2(session.report) ? session.report : null;
  const legacy = !report && session.report ? (session.report as { transcript?: string }) : null;
  const delta = report ? comparison(report, previous) : null;
  const mediaAvailable = new Date(session.expiresAt) > new Date();
  return (
    <>
      <div className="practice-breadcrumb">
        <Link href="/history">
          <ArrowLeft size={14} />
          Session history
        </Link>
        <span>/</span>
        <span>Your feedback</span>
      </div>
      <div className="page-heading">
        <div>
          <span className="eyebrow">{exercise.category.toUpperCase()} · YOUR FEEDBACK</span>
          <h1>{report?.briefing ? report.briefing.title : exercise.title}.</h1>
          <p>
            {new Date(session.createdAt).toLocaleDateString('en-US', {
              month: 'long',
              day: 'numeric',
              year: 'numeric',
            })}
            {report && ' · ' + formatDuration(report.delivery.duration)}
          </p>
        </div>
        <Link href={'/practice/' + exercise.id} className="button primary small">
          <RotateCcw size={15} />
          Practice again
        </Link>
      </div>
      {pending ? (
        <div className="analysis-pending">
          <div className="analysis-orbit">
            <AudioLines size={38} strokeWidth={1.1} />
          </div>
          <span className="eyebrow">A CLEARER PICTURE IS ON ITS WAY</span>
          <h2>{session.stage}</h2>
          <p>
            We’re listening to your recording word by word. This usually takes under a minute.
            <br />
            You can leave this page and return from your session history.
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
          <FocusCard report={report} exercise={exercise} />
          {delta && (
            <section className="panel attempt-compare">
              <div className="attempt-compare-head">
                <span className="eyebrow">COMPARED WITH YOUR PREVIOUS ATTEMPT</span>
                <p>
                  Last time’s focus: <strong>{delta.previousFocus.title}</strong>
                  {delta.resolved === true && (
                    <span className="resolved yes">
                      <Check size={13} /> Improved
                    </span>
                  )}
                  {delta.resolved === false && <span className="resolved no">Not yet</span>}
                </p>
              </div>
              <div className="attempt-metrics">
                {delta.metrics.map((m) => {
                  const diff = Math.round((m.current - m.previous) * 10) / 10;
                  const good =
                    m.better && diff !== 0 ? (m.better === 'lower' ? diff < 0 : diff > 0) : null;
                  return (
                    <div key={m.label}>
                      <span>{m.label}</span>
                      <strong>
                        {m.previous} <ArrowRight size={13} className="inline-arrow" /> {m.current}
                        <small> {m.unit}</small>
                      </strong>
                      {good !== null && (
                        <em className={good ? 'better' : 'worse'}>{good ? 'better' : 'worse'}</em>
                      )}
                    </div>
                  );
                })}
                {delta.checksPassed && (
                  <div>
                    <span>Content checks passed</span>
                    <strong>
                      {delta.checksPassed.previous}{' '}
                      <ArrowRight size={13} className="inline-arrow" /> {delta.checksPassed.current}
                      <small> of {delta.checksPassed.total}</small>
                    </strong>
                  </div>
                )}
              </div>
            </section>
          )}
          <div className="report-tabs" role="tablist">
            {['Feedback', 'Transcript', 'Method & limitations'].map((t) => (
              <button
                role="tab"
                aria-selected={tab === t}
                className={tab === t ? 'active' : ''}
                key={t}
                onClick={() => setTab(t)}
              >
                {t}
              </button>
            ))}
          </div>
          <div className="report-player-row">
            <section className="panel report-player">
              {mediaAvailable ? (
                session.audioOnly ? (
                  <div className="report-audio-player">
                    <AudioLines size={34} strokeWidth={1.2} />
                    <audio
                      ref={media}
                      controls
                      preload="metadata"
                      src={'/api/sessions/' + session.id + '/media'}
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
                  />
                )
              ) : (
                <div className="empty-state">
                  <ShieldCheck size={24} />
                  <h3>Your recording has expired.</h3>
                  <p>
                    Your transcript and feedback remain available. Recordings expire within 24
                    hours.
                  </p>
                </div>
              )}
            </section>
            <section className="panel moments-panel">
              <div className="panel-heading">
                <h2>Moments to listen to</h2>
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
                      </li>
                    );
                  })}
                </ol>
              ) : (
                <p className="quiet-note">No moment stood out. Nice and steady.</p>
              )}
            </section>
          </div>
          {tab === 'Feedback' ? (
            <>
              <DeliveryCards report={report} />
              {report.explain && report.briefing ? (
                <ExplainSection feedback={report.explain} briefing={report.briefing} />
              ) : report.content ? (
                <ContentSection
                  sessionId={session.id}
                  coach={report.content}
                  isFocus={
                    report.focus.source === 'content' &&
                    report.focus.key === report.content.topFix.check
                  }
                />
              ) : (
                <section className="panel">
                  <p className="quiet-note">Content feedback was unavailable for this attempt.</p>
                </section>
              )}
              <div className="retry-banner">
                <div>
                  <span className="eyebrow">ONE FOCUS, ONE MORE TRY</span>
                  <h2>
                    {report.briefing ? 'Spin a new topic.' : 'Answer the same question again.'}
                  </h2>
                  <p>
                    Work only on “{report.focus.title.toLowerCase()}”. Your next report will show
                    whether it changed.
                  </p>
                </div>
                <div className="retry-actions">
                  {report.briefing && (
                    <Link
                      className="button"
                      href={`/explain?topic=${report.briefing.id}&audience=${report.briefing.audience}`}
                    >
                      Same topic again
                    </Link>
                  )}
                  <Link
                    className="button primary"
                    href={report.briefing ? '/explain' : '/practice/' + exercise.id}
                  >
                    {report.briefing ? 'New topic' : 'Practice again'}
                    <ArrowRight size={16} />
                  </Link>
                </div>
              </div>
              {!report.briefing && (
                <div className="next-exercise-link">
                  <span>Ready for a new prompt?</span>
                  <Link href={'/practice/' + report.nextExerciseId}>
                    Explore your next exercise
                    <ArrowUpRight size={14} />
                  </Link>
                </div>
              )}
            </>
          ) : tab === 'Transcript' ? (
            <section className="panel">
              <div className="panel-heading">
                <h2>Your words, exactly as spoken</h2>
                <span className="tag">VERBATIM</span>
              </div>
              <div className="transcript-content">
                <p className="verbatim">
                  {report.words.map((w, i) => (
                    <span key={i}>
                      <button
                        className={w.filler ? 'word filler' : 'word'}
                        onClick={() => seek(w.t0)}
                        disabled={!mediaAvailable}
                        title={clock(w.t0)}
                      >
                        {w.w}
                      </button>{' '}
                    </span>
                  ))}
                </p>
                <div className="notice">
                  <ShieldCheck size={16} />
                  <span>
                    Filled pauses like “um” and “uh” are kept and highlighted. Click any word to
                    hear it. Speech recognition can still mishear a few words.
                  </span>
                </div>
                {!!report.delivery.fillerWords.length && (
                  <p className="quiet-note">
                    Filler words:{' '}
                    {report.delivery.fillerWords.map((f) => `${f.word} (${f.count})`).join(', ')}
                  </p>
                )}
              </div>
            </section>
          ) : (
            <section className="panel method-panel">
              <div className="panel-heading">
                <h2>How these observations are made.</h2>
                <ShieldCheck size={18} />
              </div>
              <div className="panel-body">
                <h3>Voice and pace</h3>
                <p>{report.delivery.method}</p>
                <h3>Pauses of half a second or longer</h3>
                {report.delivery.pauses.length ? (
                  <ul>
                    {report.delivery.pauses.map((p) => (
                      <li key={p.start}>
                        {clock(p.start)} · {p.duration.toFixed(1)} s
                        {p.hesitation ? ' · inside a sentence' : ''}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>No pauses of half a second or longer.</p>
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
            </section>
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
    </>
  );
}

function FocusCard({ report, exercise }: { report: ReportV2; exercise: Exercise }) {
  const f = report.focus;
  return (
    <section className="focus-card">
      <div className="focus-card-icon">
        <Target size={24} />
      </div>
      <div className="focus-card-body">
        <span className="eyebrow">YOUR FOCUS FOR THE NEXT ATTEMPT</span>
        <h2>{f.title}</h2>
        <p>{f.why}</p>
        <div className="focus-drill">
          <strong>Try this:</strong> {f.drill}
        </div>
        {report.content?.summary && <p className="quiet-note">{report.content.summary}</p>}
      </div>
      <div className="focus-card-side">
        {f.metric && (
          <div className="focus-metric">
            <strong>{f.metric.value}</strong>
            <span>{f.metric.unit}</span>
          </div>
        )}
        <Link className="button primary small" href={'/practice/' + exercise.id}>
          Try it now
          <ArrowRight size={15} />
        </Link>
      </div>
    </section>
  );
}

function DeliveryCards({ report }: { report: ReportV2 }) {
  const d = report.delivery;
  const b = d.baseline;
  const gaze = report.gaze && !report.gaze.reason ? report.gaze : null;
  const cards = [
    {
      label: 'Pace',
      value: d.wpm,
      unit: 'wpm',
      note: b?.wpm
        ? `Your usual: about ${Math.round(b.wpm)} wpm`
        : `${d.wpmSpeaking ?? '—'} wpm while speaking (pauses excluded)`,
    },
    {
      label: 'Filler words',
      value: d.fillerCount,
      unit: d.fillerCount === 1 ? 'filler' : 'fillers',
      note: `${d.fillersPerMin} per minute${b?.fillersPerMin != null ? ` · your usual ${b.fillersPerMin}` : ''}`,
    },
    {
      label: 'Pitch variation',
      value: d.pitchSd ?? '—',
      unit: 'semitones',
      note: b?.pitchSd
        ? `Your usual: ${b.pitchSd.toFixed(1)} semitones`
        : 'Compared with your own voice from your next recordings on',
    },
    gaze
      ? {
          label: 'Eye contact',
          value: Math.round((1 - gaze.awayShare - gaze.downShare) * 100),
          unit: '%',
          note: `Looking down ${Math.round(gaze.downShare * 100)}% · away ${Math.round(gaze.awayShare * 100)}%`,
        }
      : {
          label: 'Pauses',
          value: d.pauses.length,
          unit: d.pauses.length === 1 ? 'pause' : 'pauses',
          note: `${d.hesitationCount} inside a sentence · longest ${d.longestPause.toFixed(1)} s`,
        },
  ];
  return (
    <div className="report-metrics">
      {cards.map((m) => (
        <div className="stat-card" key={m.label}>
          <div>
            <span>{m.label}</span>
            <AudioLines size={14} />
          </div>
          <strong>
            {m.value}
            <small>{m.unit}</small>
          </strong>
          <p>{m.note}</p>
        </div>
      ))}
    </div>
  );
}

function ContentSection({
  sessionId,
  coach,
  isFocus,
}: {
  sessionId: string;
  coach: Coach;
  isFocus: boolean;
}) {
  const fix = coach.topFix;
  const [answers, setAnswers] = useState<string[]>(coach.factQuestions.map(() => ''));
  const [personal, setPersonal] = useState(coach.personalRewrite);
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
  return (
    <div className="report-columns">
      <section className="panel recommendations">
        <div className="panel-heading">
          <h2>
            {isFocus
              ? 'Your focus, in detail'
              : fix.check === 'polish'
                ? 'A content refinement'
                : 'The most important content fix'}
          </h2>
          <WandSparkles size={17} />
        </div>
        <div className="top-fix">
          {!isFocus && <h3>{fix.title}</h3>}
          <p>{fix.whatToChange}</p>
          {!isFocus && (
            <>
              <p className="quiet-note">{fix.whyItMatters}</p>
              <div className="focus-drill">
                <strong>30-second drill:</strong> {fix.drill}
              </div>
            </>
          )}
          {personal ? (
            <div className="rewrite-box personal">
              <span className="eyebrow">YOUR ANSWER, IMPROVED WITH YOUR FACTS</span>
              <p>{personal.rewrite}</p>
            </div>
          ) : (
            fix.rewrite && (
              <div
                className={
                  'rewrite-box ' +
                  (fix.rewriteKind === 'your_answer_improved' ? 'personal' : 'example')
                }
              >
                <span className="eyebrow">
                  {fix.rewriteKind === 'your_answer_improved'
                    ? 'YOUR ANSWER, IMPROVED'
                    : 'EXAMPLE STRUCTURE · FILL IT WITH YOUR REAL STORY'}
                </span>
                <p>{fix.rewrite}</p>
                {fix.rewriteKind === 'example_structure' && (
                  <p className="quiet-note">
                    This version includes details you didn’t say, so treat it as a template. Never
                    claim something you didn’t do.
                  </p>
                )}
              </div>
            )
          )}
          {!personal && coach.factQuestions.length > 0 && (
            <div className="fact-questions">
              <span className="eyebrow">
                TELL US THE MISSING FACTS AND WE’LL REWRITE IT WITH THEM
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
      <div className="report-aside">
        <section className="panel">
          <div className="panel-heading">
            <h2>Content checklist</h2>
            <Sparkles size={16} />
          </div>
          <ul className="check-list">
            {coach.checks.map((c) => (
              <li key={c.check} className={c.status}>
                {c.status === 'pass' ? (
                  <Check size={14} />
                ) : c.status === 'fail' ? (
                  <X size={14} />
                ) : (
                  <Minus size={14} />
                )}
                <details>
                  <summary>{c.label}</summary>
                  <p>{c.note}</p>
                  {c.evidence && <blockquote>“{c.evidence}”</blockquote>}
                </details>
              </li>
            ))}
          </ul>
        </section>
        {!!coach.strengths.length && (
          <section className="panel">
            <div className="panel-heading">
              <h2>Keep doing this</h2>
              <Check size={16} />
            </div>
            {coach.strengths.map((s) => (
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
          <h2>What you got from the reading</h2>
          <Sparkles size={17} />
        </div>
        <div className="top-fix">
          <div className={'main-idea ' + f.mainIdea.status}>
            <span className="eyebrow">MAIN IDEA · {f.mainIdea.status.toUpperCase()}</span>
            <p>{f.mainIdea.note}</p>
            {f.mainIdea.evidence && <blockquote>“{f.mainIdea.evidence}”</blockquote>}
          </div>
          <h3>
            Key ideas covered: {covered} of {f.keyPoints.length}
          </h3>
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
              <h3>Check these against the article</h3>
              {f.inaccuracies.map((i) => (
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
            <h2>Your explanation</h2>
            <WandSparkles size={16} />
          </div>
          <ul className="check-list">
            {f.checks.map((c) => (
              <li key={c.check} className={c.status}>
                {c.status === 'pass' ? <Check size={14} /> : <X size={14} />}
                <details>
                  <summary>{c.label}</summary>
                  <p>{c.note}</p>
                  {c.evidence && <blockquote>“{c.evidence}”</blockquote>}
                </details>
              </li>
            ))}
          </ul>
        </section>
        {!!f.strengths.length && (
          <section className="panel">
            <div className="panel-heading">
              <h2>Keep doing this</h2>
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
