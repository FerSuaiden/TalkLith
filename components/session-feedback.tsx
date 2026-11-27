'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  AudioLines,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock3,
  Focus,
  LoaderCircle,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { Report } from '@/lib/schemas';
import type { Exercise } from '@/lib/exercises';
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
export function SessionFeedback({
  initial,
  exercise,
  previous,
  pro,
}: {
  initial: SessionData;
  exercise: Exercise;
  previous: Report | null;
  pro: boolean;
}) {
  const [session, setSession] = useState(initial);
  const [tab, setTab] = useState('Overview');
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [waited, setWaited] = useState(0);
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
  const report = session.report as Report | null;
  const delta = report && pro ? comparison(report, previous) : null;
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
          <h1>{exercise.title}.</h1>
          <p>
            {new Date(session.createdAt).toLocaleDateString('en-US', {
              month: 'long',
              day: 'numeric',
              year: 'numeric',
            })}
            {report && ' · ' + formatDuration(report.audio.duration)} ·{' '}
            {pro ? 'Full feedback' : 'Basic feedback'}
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
            We’re processing your recording and gathering observations.
            <br />
            You can leave this page and return from your session history.
          </p>
          <div className="analysis-stages">
            {[
              'Checking your recording',
              'Measuring your audio',
              'Transcribing your response',
              'Building your coaching feedback',
            ].map((s, i) => {
              const current = [
                'Checking your recording',
                'Measuring your audio',
                'Transcribing your response',
                'Building your coaching feedback',
              ].indexOf(session.stage);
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
          {waited > 60 && (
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
          <div className="report-tabs" role="tablist">
            {['Overview', 'Transcript', 'Recording', 'Method & limitations'].map((t) => (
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
          {tab === 'Overview' ? (
            <>
              <section className="summary-panel">
                <div className="summary-icon">
                  <Sparkles size={22} />
                </div>
                <div>
                  <span className="eyebrow">YOUR SESSION, IN PERSPECTIVE</span>
                  <h2>
                    {report.content?.summary || 'Your transcript and audio measurements are ready.'}
                  </h2>
                  <span className="quiet-note">
                    {report.content
                      ? 'AI coaching assessment · Review the evidence and use your judgment.'
                      : 'Content feedback was unavailable for this attempt.'}
                  </span>
                </div>
              </section>
              <div className="report-metrics">
                {[
                  {
                    label: 'Speaking pace',
                    value: report.audio.wordsPerMinute,
                    unit: 'wpm',
                    note: 'Words ÷ recording duration',
                    delta: delta
                      ? `${delta.pace > 0 ? '+' : ''}${delta.pace} wpm vs. previous`
                      : null,
                  },
                  {
                    label: 'Filler candidates',
                    value: report.audio.fillerCount,
                    unit: 'in transcript',
                    note: `${report.audio.fillersPer100Words} per 100 words`,
                    delta: delta
                      ? `${delta.fillers > 0 ? '+' : ''}${delta.fillers} per 100 words vs. previous`
                      : null,
                  },
                  {
                    label: 'Low-energy intervals',
                    value: report.audio.lowEnergyIntervals.length,
                    unit: 'intervals',
                    note: `${report.audio.lowEnergySeconds}s below threshold`,
                    delta: null,
                  },
                  {
                    label: 'Words spoken',
                    value: report.audio.wordCount,
                    unit: 'words',
                    note: 'Estimated from the transcript',
                    delta: null,
                  },
                ].map((m) => (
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
                    {m.delta && <span className="metric-comparison">{m.delta}</span>}
                  </div>
                ))}
              </div>
              <div className="report-columns">
                <section className="panel recommendations">
                  <div className="panel-heading">
                    <h2>Your next practice priorities</h2>
                    <span className="tag">{pro ? 'UP TO 3' : 'BASIC'}</span>
                  </div>
                  {report.content?.recommendations.length ? (
                    <div>
                      {report.content.recommendations.map((r, i) => (
                        <article className="recommendation" key={i}>
                          <div className="recommendation-heading">
                            <span>0{i + 1}</span>
                            <h3>{r.title}</h3>
                          </div>
                          <p>{r.observation}</p>
                          <blockquote>“{r.evidence}”</blockquote>
                          <p className="why">
                            <strong>Why it matters</strong>
                            {r.why}
                          </p>
                          <div className="practice-action">
                            <span>
                              <Focus size={13} />
                              TRY THIS NEXT
                            </span>
                            <p>{r.practice}</p>
                          </div>
                          {r.alternative && (
                            <details className="alternative">
                              <summary>
                                A stronger way to phrase it
                                <ChevronDown size={13} />
                              </summary>
                              <p>“{r.alternative}”</p>
                            </details>
                          )}
                        </article>
                      ))}
                    </div>
                  ) : (
                    <div className="panel-body">
                      <p>
                        No evidence-backed content recommendations were available for this response.
                        Review your transcript and try the same prompt again.
                      </p>
                    </div>
                  )}
                  {!pro && (
                    <div className="report-upsell">
                      <Sparkles size={16} />
                      <p>
                        Build a fuller practice routine with detailed feedback and attempt
                        comparisons.
                      </p>
                      <Link href="/settings">
                        Explore Pro
                        <ArrowUpRight size={14} />
                      </Link>
                    </div>
                  )}
                </section>
                <div className="report-aside">
                  <section className="panel">
                    <div className="panel-heading">
                      <h2>Keep building on this</h2>
                      <CheckCircle2 size={17} />
                    </div>
                    <div className="strengths">
                      {report.content?.strengths.length ? (
                        report.content.strengths.map((s, i) => (
                          <div key={i}>
                            <span>
                              <Check size={14} />
                              {s.title}
                            </span>
                            <p>{s.detail}</p>
                            <blockquote>“{s.evidence}”</blockquote>
                          </div>
                        ))
                      ) : (
                        <p>
                          Strengths will appear when the content assessment has enough transcript
                          evidence.
                        </p>
                      )}
                    </div>
                  </section>
                  <section className="panel">
                    <div className="panel-heading">
                      <h2>Content rubric</h2>
                      <span className="tag">1–5</span>
                    </div>
                    <div className="rubric">
                      {report.content?.rubric.map((r) => (
                        <details key={r.dimension}>
                          <summary>
                            <span>{r.dimension}</span>
                            <div className="rubric-dots">
                              {Array.from({ length: 5 }, (_, i) => (
                                <i key={i} className={i < r.score ? 'filled' : ''} />
                              ))}
                            </div>
                            <span>{r.score}/5</span>
                          </summary>
                          <p>{r.reason}</p>
                          <blockquote>“{r.evidence}”</blockquote>
                        </details>
                      ))}
                      <p className="quiet-note">
                        Ordinal coaching indicators. 1 = not yet demonstrated; 3 = clear with a
                        specific gap; 5 = consistently clear and well supported. Ratings are
                        subjective.
                      </p>
                    </div>
                  </section>
                </div>
              </div>
              <section className="panel visual-panel">
                <div className="panel-heading">
                  <h2>
                    <Focus size={17} />
                    Observable movement
                  </h2>
                  <span className="tag">EXPERIMENTAL</span>
                </div>
                <div className="panel-body">
                  {report.visual && !report.visual.reason ? (
                    <>
                      <div className="visual-stats">
                        <div>
                          <span>Shoulder line, relative to camera</span>
                          <strong>{report.visual.shoulderTiltDegrees}°</strong>
                        </div>
                        <div>
                          <span>Mean lateral nose displacement</span>
                          <strong>
                            {report.visual.noseDisplacement}
                            <small>shoulder widths</small>
                          </strong>
                        </div>
                        <div>
                          <span>Cumulative wrist travel</span>
                          <strong>
                            {report.visual.wristTravel ?? 'Unavailable'}
                            {report.visual.wristTravel !== null && <small>shoulder widths</small>}
                          </strong>
                        </div>
                      </div>
                      <p>
                        {report.visual.validSamples} valid samples out of{' '}
                        {report.visual.sampleCount}. Wrist travel depends on sample duration and is
                        not compared across attempts. Camera-relative values do not indicate good or
                        bad posture.
                      </p>
                    </>
                  ) : (
                    <p>
                      {report.visual?.reason ||
                        'Visual observations were not available for this session. Audio-only mode, disabled visual analysis, or limited camera framing can cause this.'}
                    </p>
                  )}
                  <span className="quiet-note">
                    These observations describe movement. They do not reveal confidence, emotion,
                    personality, honesty, or employability.
                  </span>
                </div>
              </section>
              {delta && (
                <div className="comparison-note">
                  <RotateCcw size={16} />
                  <p>
                    Compared with your previous attempt of this exercise using analysis version{' '}
                    {report.version}.{' '}
                    {delta.structure !== null && delta.previousStructure !== null
                      ? `Structure rubric: ${delta.previousStructure}/5 → ${delta.structure}/5. `
                      : ''}
                    A change in pace or filler frequency is not automatically an improvement;
                    consider your context and message.
                  </p>
                </div>
              )}
              <div className="retry-banner">
                <div>
                  <span className="eyebrow">TAKE ONE INSIGHT INTO YOUR NEXT ATTEMPT</span>
                  <h2>Progress begins with the next try.</h2>
                  <p>Repeat the same prompt and put one practice priority to work.</p>
                </div>
                <Link className="button primary" href={'/practice/' + exercise.id}>
                  Practice again
                  <ArrowRight size={16} />
                </Link>
              </div>
              <div className="next-exercise-link">
                <span>Ready for a new prompt?</span>
                <Link href={'/practice/' + report.nextExerciseId}>
                  Explore your next exercise
                  <ArrowUpRight size={14} />
                </Link>
              </div>
            </>
          ) : tab === 'Transcript' ? (
            <section className="panel">
              <div className="panel-heading">
                <h2>Your words, in writing</h2>
                <span className="tag">AUTOMATIC TRANSCRIPTION</span>
              </div>
              <div className="transcript-content">
                <p>{report.transcript}</p>
                <div className="notice">
                  <ShieldCheck size={16} />
                  <span>
                    Speech recognition can make mistakes and omit filler words. Review this
                    transcript before interpreting feedback. Word-level timestamps are unavailable
                    for this transcription model.
                  </span>
                </div>
                {!!report.audio.fillers.length && (
                  <p className="quiet-note">
                    Filler candidates:{' '}
                    {report.audio.fillers.map((f) => `${f.word} (${f.count})`).join(', ')}
                  </p>
                )}
                {!!report.audio.repetitions.length && (
                  <p className="quiet-note">
                    Immediate repeated words:{' '}
                    {report.audio.repetitions.map((r) => `${r.phrase} (${r.count})`).join(', ')}
                  </p>
                )}
              </div>
            </section>
          ) : tab === 'Recording' ? (
            <section className="panel recording-report">
              <div className="panel-heading">
                <h2>Listen with a fresh perspective.</h2>
                <Clock3 size={17} />
              </div>
              {new Date(session.expiresAt) > new Date() ? (
                <>
                  {session.audioOnly ? (
                    <div className="report-audio-player">
                      <AudioLines size={40} strokeWidth={1.2} />
                      <audio controls src={'/api/sessions/' + session.id + '/media'} />
                    </div>
                  ) : (
                    <video controls playsInline src={'/api/sessions/' + session.id + '/media'} />
                  )}
                  <p>
                    Private recording. Expires {new Date(session.expiresAt).toLocaleString('en-US')}
                    . Your report stays available until you delete it.
                  </p>
                </>
              ) : (
                <div className="empty-state">
                  <ShieldCheck size={27} />
                  <h3>Your recording has expired.</h3>
                  <p>
                    Your transcript and feedback remain available. Uploaded recordings expire within
                    24 hours.
                  </p>
                </div>
              )}
            </section>
          ) : (
            <section className="panel method-panel">
              <div className="panel-heading">
                <h2>Understand the observations.</h2>
                <ShieldCheck size={18} />
              </div>
              <div className="panel-body">
                <h3>Audio measurements</h3>
                <p>{report.audio.method}</p>
                <p>
                  Mean recording amplitude: {report.audio.meanVolumeDb ?? 'Unavailable'} dBFS. Peak:{' '}
                  {report.audio.peakVolumeDb ?? 'Unavailable'} dBFS. These depend on microphone gain
                  and are not calibrated sound-pressure levels.
                </p>
                <h3>Low-energy intervals</h3>
                <p>
                  Below -35 dB for at least 0.5 seconds. These may be pauses, quiet speech, or
                  microphone behavior.
                </p>
                {report.audio.lowEnergyIntervals.length ? (
                  <ul>
                    {report.audio.lowEnergyIntervals.map((i, index) => (
                      <li key={index}>
                        {formatDuration(i.start)}–{formatDuration(i.end)} · {i.duration.toFixed(1)}{' '}
                        seconds
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>No intervals met this threshold.</p>
                )}
                <h3>Interpretation and limitations</h3>
                <ul>
                  {report.limitations.map((l) => (
                    <li key={l}>{l}</li>
                  ))}
                </ul>
                <p>
                  Analysis version {report.version}. Reports with different analysis versions are
                  not compared. No overall communication score is calculated.
                </p>
              </div>
            </section>
          )}
        </>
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
