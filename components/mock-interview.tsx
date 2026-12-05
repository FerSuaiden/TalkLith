'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  LoaderCircle,
  Mic,
  RotateCcw,
  Square,
  Target,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { MOCK_ANSWER_SECONDS, type MockReport, type MockView } from '@/lib/mock-interview';
import { formatDuration } from './ui';

/** Picks the opening question and starts a mock interview. */
export function MockStart({
  questions,
  ready,
}: {
  questions: { id: string; title: string; prompt: string }[];
  ready: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  async function start(id: string) {
    setBusy(id);
    setError('');
    try {
      const r = await fetch('/api/mock', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ exerciseId: id }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error);
      router.push('/mock-interview/' + data.id);
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : 'Please try again.');
      setBusy('');
    }
  }
  return (
    <section className="mock-start">
      <h2>Choose the opening question</h2>
      <div className="q-grid">
        {questions.map((q) => (
          <button
            type="button"
            key={q.id}
            className="q-card mock-q"
            disabled={!!busy || !ready}
            onClick={() => start(q.id)}
          >
            <strong>{q.title}</strong>
            <span className="q-prompt">{q.prompt}</span>
            <span className="q-foot">
              {busy === q.id ? 'Starting…' : 'Start interview'}
              {busy === q.id ? (
                <LoaderCircle className="spin" size={15} />
              ) : (
                <ArrowRight size={15} />
              )}
            </span>
          </button>
        ))}
      </div>
      {!ready && (
        <p className="error-message">AI analysis is not configured in this environment.</p>
      )}
      {error && (
        <p className="error-message" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

const VOICE_KEY = 'talklith.mock.voice';

/** Reads the question aloud with the browser's own voice (free; quality depends on the system). */
function useInterviewerVoice() {
  const [on, setOn] = useState(true);
  const [speaking, setSpeaking] = useState(false);
  // set after mount: the server render has no window, so this can't be decided during render
  const [supported, setSupported] = useState(false);
  useEffect(() => {
    setSupported('speechSynthesis' in window);
    setOn(localStorage.getItem(VOICE_KEY) !== 'off');
    return () => {
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    };
  }, []);
  const speak = useCallback(
    (text: string) => {
      if (!supported || !on) return;
      const synth = window.speechSynthesis;
      synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      const voices = synth.getVoices().filter((v) => v.lang.startsWith('en'));
      u.voice =
        voices.find(
          (v) => v.lang === 'en-US' && /natural|neural|google|samantha|aria|jenny/i.test(v.name),
        ) ??
        voices.find((v) => v.lang === 'en-US') ??
        voices[0] ??
        null;
      u.lang = 'en-US';
      u.rate = 0.98;
      u.onstart = () => setSpeaking(true);
      u.onend = () => setSpeaking(false);
      u.onerror = () => setSpeaking(false);
      synth.speak(u);
    },
    [on, supported],
  );
  const stop = useCallback(() => {
    if (supported) window.speechSynthesis.cancel();
    setSpeaking(false);
  }, [supported]);
  const toggle = () => {
    const next = !on;
    setOn(next);
    localStorage.setItem(VOICE_KEY, next ? 'on' : 'off');
    if (!next) stop();
  };
  return { on, speaking, supported, speak, stop, toggle };
}

type Phase = 'ready' | 'recording' | 'uploading';

/** The conversation: the interviewer asks, you answer out loud, the next question is written from your answer. */
export function MockRoom({
  initial,
  title,
  total,
}: {
  initial: MockView;
  title: string;
  total: number;
}) {
  const [view, setView] = useState(initial);
  const [phase, setPhase] = useState<Phase>('ready');
  const [error, setError] = useState('');
  const [seconds, setSeconds] = useState(0);
  const [level, setLevel] = useState(0);
  const voice = useInterviewerVoice();
  const stream = useRef<MediaStream | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const started = useRef(0);
  const spoken = useRef(-1);

  const current = view.turns[view.turns.length - 1];
  const waiting =
    view.status === 'active' &&
    (current.status === 'queued' || current.status === 'processing' || current.status === 'done');
  const answering =
    view.status === 'active' && (current.status === 'asked' || current.status === 'failed');

  // poll while the answer is being transcribed and the next question (or the debrief) is written
  useEffect(() => {
    if (!waiting) return;
    let stopped = false;
    let t: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const r = await fetch('/api/mock/' + view.id, { cache: 'no-store' });
        if (r.ok && !stopped) setView(await r.json());
      } catch {}
      if (!stopped) t = setTimeout(poll, 2000);
    };
    t = setTimeout(poll, 1500);
    return () => {
      stopped = true;
      clearTimeout(t);
    };
  }, [waiting, view.id]);

  // the interviewer reads each new question once
  const { speak } = voice;
  useEffect(() => {
    if (answering && current.status === 'asked' && spoken.current !== current.index) {
      spoken.current = current.index;
      const id = setTimeout(() => speak(current.question), 400);
      return () => clearTimeout(id);
    }
  }, [answering, current.status, current.index, current.question, speak]);

  // microphone level while recording
  useEffect(() => {
    if (phase !== 'recording' || !stream.current) return;
    let raf = 0;
    let context: AudioContext | undefined;
    try {
      context = new AudioContext();
      const analyser = context.createAnalyser();
      analyser.fftSize = 256;
      context.createMediaStreamSource(stream.current).connect(analyser);
      const data = new Uint8Array(analyser.fftSize);
      let last = 0;
      const draw = (now: number) => {
        analyser.getByteTimeDomainData(data);
        if (now - last > 100) {
          const rms = Math.sqrt(data.reduce((n, v) => n + ((v - 128) / 128) ** 2, 0) / data.length);
          setLevel(Math.min(100, rms * 450));
          last = now;
        }
        raf = requestAnimationFrame(draw);
      };
      raf = requestAnimationFrame(draw);
    } catch {}
    return () => {
      cancelAnimationFrame(raf);
      context?.close().catch(() => {});
      setLevel(0);
    };
  }, [phase]);

  useEffect(
    () => () => {
      if (timer.current) clearInterval(timer.current);
      if (recorder.current?.state === 'recording') recorder.current.stop();
      stream.current?.getTracks().forEach((t) => t.stop());
    },
    [],
  );

  async function startAnswer() {
    setError('');
    voice.stop();
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)
        throw new Error(
          'Your browser can’t record here. Try a current Chrome, Edge, Firefox or Safari.',
        );
      const media = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      stream.current = media;
      const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find((t) =>
        MediaRecorder.isTypeSupported(t),
      );
      const rec = new MediaRecorder(media, {
        ...(type ? { mimeType: type } : {}),
        audioBitsPerSecond: 64000,
      });
      recorder.current = rec;
      chunks.current = [];
      rec.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      rec.onstop = () => {
        media.getTracks().forEach((t) => t.stop());
        stream.current = null;
        void upload(new Blob(chunks.current, { type: rec.mimeType }));
      };
      rec.start(500);
      started.current = Date.now();
      setSeconds(0);
      setPhase('recording');
      timer.current = setInterval(() => {
        const s = Math.floor((Date.now() - started.current) / 1000);
        setSeconds(s);
        if (s >= MOCK_ANSWER_SECONDS) finishAnswer();
      }, 250);
    } catch (e) {
      stream.current?.getTracks().forEach((t) => t.stop());
      setError(
        e instanceof DOMException
          ? 'We couldn’t use your microphone. Check the browser permission and try again.'
          : e instanceof Error
            ? e.message
            : 'Recording could not start.',
      );
    }
  }

  function finishAnswer() {
    if (timer.current) clearInterval(timer.current);
    if (recorder.current?.state === 'recording') {
      setPhase('uploading');
      recorder.current.stop();
    }
  }

  async function upload(blob: Blob) {
    try {
      const form = new FormData();
      form.append('index', String(current.index));
      form.append('recording', blob, blob.type.includes('mp4') ? 'answer.m4a' : 'answer.webm');
      const r = await fetch('/api/mock/' + view.id + '/answer', { method: 'POST', body: form });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error);
      setView((v) => ({
        ...v,
        turns: v.turns.map((t) =>
          t.index === current.index ? { ...t, status: 'queued', error: null } : t,
        ),
      }));
    } catch (e) {
      setError(
        e instanceof Error && e.message
          ? e.message
          : 'The answer could not be sent. Please try again.',
      );
    } finally {
      setPhase('ready');
    }
  }

  if (view.status === 'completed' && view.report)
    return (
      <MockDebriefView
        id={view.id}
        title={title}
        report={view.report}
        withAudio={new Set(view.turns.filter((t) => t.hasAudio).map((t) => t.index))}
        expiresAt={view.expiresAt}
      />
    );

  const tooShort = phase === 'recording' && seconds < 3;
  const orbState = voice.speaking
    ? 'speaking'
    : waiting
      ? 'thinking'
      : phase === 'recording'
        ? 'listening'
        : 'idle';
  return (
    <>
      <Link className="rec-back" href="/mock-interview">
        <ArrowLeft size={15} />
        Mock interview
      </Link>
      <h1 className="rec-title">{title}</h1>
      <div className="mock-room">
        <div className="mock-stage">
          <div className="mock-progress" aria-label={`Question ${current.index + 1} of ${total}`}>
            {Array.from({ length: total }, (_, i) => (
              <span
                key={i}
                className={i < current.index ? 'done' : i === current.index ? 'current' : ''}
              />
            ))}
            <em>
              Question {current.index + 1} of {total}
              {current.index > 0 ? ' · follow-up' : ''}
            </em>
          </div>
          <div className={'mock-interviewer ' + orbState}>
            <div
              className="mock-orb"
              style={phase === 'recording' ? { transform: `scale(${1 + level / 220})` } : undefined}
              aria-hidden
            >
              <span />
            </div>
            <span className="mock-who">
              {orbState === 'speaking'
                ? 'Interviewer is asking…'
                : orbState === 'thinking'
                  ? 'Interviewer is thinking about your answer…'
                  : orbState === 'listening'
                    ? 'Listening'
                    : 'Interviewer'}
            </span>
          </div>
          {waiting ? (
            <div className="mock-wait" role="status">
              <LoaderCircle className="spin" size={18} />
              {current.index + 1 >= total
                ? 'Writing your debrief…'
                : 'Preparing the next question…'}
            </div>
          ) : (
            <>
              {current.basis && (
                <p className="mock-basis">
                  You said: <q>{current.basis}</q>
                </p>
              )}
              <p className="mock-question">“{current.question}”</p>
              {current.status === 'failed' && current.error && (
                <p className="notice warning" role="alert">
                  {current.error}
                </p>
              )}
              <div className="mock-controls">
                {phase === 'recording' ? (
                  <>
                    <span className="mock-timer">
                      <i className="record-dot" /> {formatDuration(seconds)}
                      <span> / {formatDuration(MOCK_ANSWER_SECONDS)}</span>
                    </span>
                    <button
                      type="button"
                      className="button stop-button"
                      onClick={finishAnswer}
                      disabled={tooShort}
                    >
                      <Square size={12} fill="currentColor" /> Finish answer
                    </button>
                  </>
                ) : phase === 'uploading' ? (
                  <span className="mock-wait">
                    <LoaderCircle className="spin" size={17} /> Sending your answer…
                  </span>
                ) : (
                  <>
                    <button type="button" className="button primary" onClick={startAnswer}>
                      <Mic size={16} />{' '}
                      {current.status === 'failed' ? 'Answer again' : 'Start answering'}
                    </button>
                    {voice.supported && (
                      <button
                        type="button"
                        className="button ghost small"
                        onClick={() => speak(current.question)}
                        disabled={!voice.on}
                      >
                        <RotateCcw size={14} /> Repeat question
                      </button>
                    )}
                  </>
                )}
              </div>
            </>
          )}
          {error && (
            <p className="error-message" role="alert">
              {error}
            </p>
          )}
        </div>
        <aside className="mock-aside">
          {voice.supported && (
            <button
              type="button"
              className="mock-voice"
              onClick={voice.toggle}
              aria-pressed={voice.on}
            >
              {voice.on ? <Volume2 size={15} /> : <VolumeX size={15} />}
              {voice.on ? 'Interviewer voice on' : 'Interviewer voice off'}
            </button>
          )}
          <h2>How it works</h2>
          <ol>
            <li>
              Listen to the question, then press Start answering and speak as you would in the
              interview.
            </li>
            <li>The interviewer asks a follow-up about what you just said.</li>
            <li>After {total} questions you get a debrief of the whole conversation.</li>
          </ol>
          <p className="quiet-note">
            Audio only. Recordings are deleted after 24 hours; transcripts and the debrief stay.
          </p>
        </aside>
      </div>
    </>
  );
}

function MockDebriefView({
  id,
  title,
  report,
  withAudio,
  expiresAt,
}: {
  id: string;
  title: string;
  report: MockReport;
  /** Answers whose recording is still stored (deleted after the retention period). */
  withAudio: Set<number>;
  expiresAt: string;
}) {
  const d = report.debrief;
  const audio = new Date(expiresAt) > new Date();
  return (
    <>
      <Link className="rec-back" href="/mock-interview">
        <ArrowLeft size={15} />
        Mock interview
      </Link>
      <div className="report-head">
        <h1 className="rec-title">{title}</h1>
        <p>
          Mock interview · {report.turns.length}{' '}
          {report.turns.length === 1 ? 'question' : 'questions'}
        </p>
      </div>
      {d ? (
        <section className="focus-card">
          <div className="focus-card-body">
            <span className="next-label">
              <Target size={15} /> Your one thing to work on
            </span>
            <h2>{d.focus.title}</h2>
            <p className="focus-why">{d.focus.why}</p>
            <div className="focus-drill">
              <strong>Try this:</strong> {d.focus.drill}
            </div>
          </div>
        </section>
      ) : (
        <div className="notice">{report.debriefError}</div>
      )}
      {d && (
        <section className="mock-summary">
          <p className="report-lead">{d.summary}</p>
          <p>
            <strong>Follow-ups:</strong> {d.followUps}
          </p>
        </section>
      )}
      <ol className="mock-turns">
        {report.turns.map((t) => {
          const a = d?.answers.find((x) => x.index === t.index);
          const n = t.numbers;
          return (
            <li key={t.index} className="panel mock-turn">
              <div className="panel-heading">
                <h3>{t.index === 0 ? 'Opening question' : `Follow-up ${t.index}`}</h3>
                <span className="panel-hint">{formatDuration(n.duration)}</span>
              </div>
              <div className="mock-turn-body">
                {t.basis && (
                  <p className="mock-basis">
                    Because you said: <q>{t.basis}</q>
                  </p>
                )}
                <p className="mock-turn-q">“{t.question}”</p>
                {audio && withAudio.has(t.index) && (
                  <audio controls preload="none" src={`/api/mock/${id}/media/${t.index}`} />
                )}
                <ul className="mock-numbers">
                  <li>
                    <strong>{n.wpm}</strong> wpm
                  </li>
                  <li>
                    <strong>{n.fillersPerMin}</strong> fillers/min
                  </li>
                  <li>
                    <strong>{n.hesitationCount}</strong> mid-sentence{' '}
                    {n.hesitationCount === 1 ? 'pause' : 'pauses'}
                  </li>
                </ul>
                {a && (
                  <div className="mock-feedback">
                    <p>
                      <Check size={14} className="ok" /> {a.wentWell}
                    </p>
                    <p>
                      <ArrowRight size={14} className="fix" /> {a.toImprove}
                    </p>
                    {a.quote && <blockquote>“{a.quote}”</blockquote>}
                  </div>
                )}
                <details className="mock-transcript">
                  <summary>Your words</summary>
                  <p className="verbatim">
                    {t.words.map((w, i) => (
                      <span key={i} className={w.filler ? 'word filler' : 'word'}>
                        {w.w}{' '}
                      </span>
                    ))}
                  </p>
                </details>
              </div>
            </li>
          );
        })}
      </ol>
      <div className="retry-banner">
        <div>
          <h2>Run it again</h2>
          <p>
            Work on “{d?.focus.title ?? 'your answers'}”. The follow-ups will change with what you
            say.
          </p>
        </div>
        <div className="retry-actions">
          <Link className="button primary" href="/mock-interview">
            New mock interview <ArrowRight size={16} />
          </Link>
        </div>
      </div>
    </>
  );
}
