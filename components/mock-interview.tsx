'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Download,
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
import {
  MOCK_ANSWER_SECONDS,
  MOCK_COUNTDOWN,
  type Interviewer,
  type MockReport,
  type MockView,
} from '@/lib/mock-interview';
import { InterviewerAvatar, type AvatarState } from './interviewer-avatar';
import { MockTranscript } from './mock-transcript';
import { ExpandableGrid } from './expandable-grid';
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
      <ExpandableGrid
        label="questions"
        items={questions.map((q) => (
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
      />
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
/** An empty WAV, played inside the first click so later questions may play without another click (blob: is allowed by the CSP). */
function silence() {
  const h = new DataView(new ArrayBuffer(44));
  const text = (o: number, t: string) =>
    [...t].forEach((c, i) => h.setUint8(o + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  h.setUint32(4, 36, true);
  text(8, 'WAVEfmt ');
  h.setUint32(16, 16, true);
  h.setUint16(20, 1, true);
  h.setUint16(22, 1, true);
  h.setUint32(24, 8000, true);
  h.setUint32(28, 16000, true);
  h.setUint16(32, 2, true);
  h.setUint16(34, 16, true);
  text(36, 'data');
  h.setUint32(40, 0, true);
  return URL.createObjectURL(new Blob([h.buffer], { type: 'audio/wav' }));
}

type Phase = 'idle' | 'asking' | 'countdown' | 'recording' | 'uploading';

/**
 * The conversation: the interviewer reads the question (Gemini voice, the browser's voice as a fallback), a 3-second
 * countdown starts recording on its own, and the next question is written from your answer.
 */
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
  const [phase, setPhase] = useState<Phase>('idle');
  const [engaged, setEngaged] = useState(false);
  const [talking, setTalking] = useState<'audio' | 'synthetic' | null>(null);
  const [count, setCount] = useState(MOCK_COUNTDOWN);
  const [error, setError] = useState('');
  const [seconds, setSeconds] = useState(0);
  const [level, setLevel] = useState(0);
  const [mouth, setMouth] = useState(0);
  const [voiceOn, setVoiceOn] = useState(true);
  const stream = useRef<MediaStream | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const countTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const started = useRef(0);
  const asked = useRef(-1);
  const audio = useRef<HTMLAudioElement | null>(null);
  const audioCtx = useRef<AudioContext | null>(null);
  const voiceLevel = useRef<AnalyserNode | null>(null);
  const askToken = useRef(0);

  const current = view.turns[view.turns.length - 1];
  const who = view.interviewer;
  const waiting =
    view.status === 'active' &&
    (current.status === 'queued' || current.status === 'processing' || current.status === 'done');
  const answerable =
    view.status === 'active' && (current.status === 'asked' || current.status === 'failed');

  useEffect(() => setVoiceOn(localStorage.getItem(VOICE_KEY) !== 'off'), []);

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
      if (!stopped) t = setTimeout(poll, 1500);
    };
    t = setTimeout(poll, 1200);
    return () => {
      stopped = true;
      clearTimeout(t);
    };
  }, [waiting, view.id]);

  const stopTalking = useCallback(() => {
    askToken.current++;
    audio.current?.pause();
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    setTalking(null);
  }, []);

  const clearCountdown = () => {
    if (countTimer.current) clearInterval(countTimer.current);
    countTimer.current = null;
  };

  const startCountdown = useCallback(() => {
    clearCountdown();
    setCount(MOCK_COUNTDOWN);
    setPhase('countdown');
    countTimer.current = setInterval(() => setCount((c) => c - 1), 1000);
  }, []);

  /** Browser voice: the fallback when there is no generated audio. */
  const speakBrowser = useCallback((text: string, token: number, done: () => void) => {
    let finished = false;
    const finish = () => {
      if (finished || token !== askToken.current) return;
      finished = true;
      done();
    };
    // some browsers never fire "end" (or have no voices): move on after about the time the question takes to say
    setTimeout(finish, Math.max(3000, text.split(/\s+/).length * 420 + 1500));
    if (!('speechSynthesis' in window)) return finish();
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
    u.onstart = () => token === askToken.current && setTalking('synthetic');
    u.onend = u.onerror = finish;
    synth.speak(u);
  }, []);

  /** The interviewer reads the question, then the countdown starts. */
  const ask = useCallback(
    (index: number, question: string, voice: 'ready' | 'pending' | 'none') => {
      stopTalking();
      clearCountdown();
      const token = askToken.current;
      const done = () => {
        if (token !== askToken.current) return;
        setTalking(null);
        startCountdown();
      };
      if (!voiceOn) {
        setPhase('asking');
        setTimeout(done, 700);
        return;
      }
      setPhase('asking');
      const el = audio.current;
      if (!el || voice === 'none') return speakBrowser(question, token, done);
      if (voice === 'pending') {
        // the text is already on screen; the voice is usually a second or two behind. Wait up to 6 s for it.
        const until = Date.now() + 6000;
        const check = async () => {
          if (token !== askToken.current) return;
          let state: string = 'pending';
          try {
            const r = await fetch('/api/mock/' + view.id, { cache: 'no-store' });
            if (r.ok)
              state =
                ((await r.json()) as MockView).turns.find((t) => t.index === index)?.voice ??
                'none';
          } catch {}
          if (token !== askToken.current) return;
          if (state === 'ready') return play();
          if (state === 'none' || Date.now() > until) return speakBrowser(question, token, done);
          setTimeout(check, 500);
        };
        void check();
        return;
      }
      play();
      function play() {
        if (!el) return;
        let fellBack = false;
        const fallback = () => {
          if (fellBack || token !== askToken.current) return;
          fellBack = true;
          speakBrowser(question, token, done);
        };
        el.onplaying = () => token === askToken.current && setTalking('audio');
        el.onended = done;
        el.onerror = fallback;
        el.src = `/api/mock/${view.id}/voice/${index}`;
        el.play().catch(fallback);
        // the opening may be generated on first use; don't keep the candidate waiting forever
        setTimeout(() => el.paused && el.currentTime === 0 && fallback(), 15000);
      }
    },
    [view.id, voiceOn, speakBrowser, startCountdown, stopTalking],
  );

  // each new question is asked once, as soon as it arrives (after the first click)
  useEffect(() => {
    if (engaged && answerable && current.status === 'asked' && asked.current !== current.index) {
      asked.current = current.index;
      ask(current.index, current.question, current.voice);
    }
  }, [engaged, answerable, current.status, current.index, current.question, current.voice, ask]);

  // mouth follows the generated voice
  useEffect(() => {
    if (talking !== 'audio' || !voiceLevel.current) return;
    const analyser = voiceLevel.current;
    const data = new Uint8Array(analyser.fftSize);
    let raf = 0;
    const draw = () => {
      analyser.getByteTimeDomainData(data);
      const rms = Math.sqrt(data.reduce((n, v) => n + ((v - 128) / 128) ** 2, 0) / data.length);
      setMouth(Math.min(1, rms * 6));
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      setMouth(0);
    };
  }, [talking]);

  // microphone level while recording
  useEffect(() => {
    if (phase !== 'recording' || !stream.current || !audioCtx.current) return;
    const ctx = audioCtx.current;
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    const source = ctx.createMediaStreamSource(stream.current);
    source.connect(analyser);
    const data = new Uint8Array(analyser.fftSize);
    let raf = 0;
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
    return () => {
      cancelAnimationFrame(raf);
      source.disconnect();
      setLevel(0);
    };
  }, [phase]);

  const release = useCallback(() => {
    if (timer.current) clearInterval(timer.current);
    clearCountdown();
    if (recorder.current?.state === 'recording') recorder.current.stop();
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    audio.current?.pause();
  }, []);
  useEffect(() => release, [release]);
  // the microphone is closed once the interview is over
  useEffect(() => {
    if (view.status !== 'active') release();
  }, [view.status, release]);

  /** The first click: microphone permission and audio unlocked, then the interview runs on its own. */
  async function engage() {
    setError('');
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)
        throw new Error(
          'Your browser can’t record here. Try a current Chrome, Edge, Firefox or Safari.',
        );
      const el = audio.current ?? new Audio();
      audio.current = el;
      el.preload = 'auto';
      el.src = silence();
      void el.play().catch(() => {});
      if ('speechSynthesis' in window)
        window.speechSynthesis.speak(new SpeechSynthesisUtterance(''));
      if (!audioCtx.current) {
        const ctx = new AudioContext();
        audioCtx.current = ctx;
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        ctx.createMediaElementSource(el).connect(analyser);
        analyser.connect(ctx.destination);
        voiceLevel.current = analyser;
      }
      void audioCtx.current.resume();
      stream.current = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      setEngaged(true);
      if (current.status === 'failed') {
        asked.current = current.index;
        setPhase('idle');
      }
    } catch (e) {
      setError(
        e instanceof DOMException
          ? 'We couldn’t use your microphone. Check the browser permission and try again.'
          : e instanceof Error
            ? e.message
            : 'The interview could not start.',
      );
    }
  }

  const startRecording = useCallback(() => {
    clearCountdown();
    stopTalking();
    const media = stream.current;
    if (!media || !media.getAudioTracks().some((t) => t.readyState === 'live')) {
      setEngaged(false);
      setPhase('idle');
      setError('Your microphone disconnected. Reconnect it and continue.');
      return;
    }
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
    rec.onstop = () => void upload(new Blob(chunks.current, { type: rec.mimeType }));
    rec.start(500);
    started.current = Date.now();
    setSeconds(0);
    setPhase('recording');
    timer.current = setInterval(() => {
      const s = Math.floor((Date.now() - started.current) / 1000);
      setSeconds(s);
      if (s >= MOCK_ANSWER_SECONDS) finishAnswer();
    }, 250);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stopTalking]);

  useEffect(() => {
    if (phase === 'countdown' && count <= 0) startRecording();
  }, [phase, count, startRecording]);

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
      setPhase('idle');
    }
  }

  function toggleVoice() {
    const next = !voiceOn;
    setVoiceOn(next);
    localStorage.setItem(VOICE_KEY, next ? 'on' : 'off');
    if (!next && phase === 'asking') {
      stopTalking();
      startCountdown();
    }
  }

  if (view.status === 'completed' && view.report)
    return (
      <MockDebriefView
        id={view.id}
        title={title}
        report={view.report}
        interviewer={who}
        withAudio={new Set(view.turns.filter((t) => t.hasAudio).map((t) => t.index))}
        expiresAt={view.expiresAt}
      />
    );

  const avatarState: AvatarState = talking
    ? 'speaking'
    : waiting
      ? 'thinking'
      : phase === 'recording' || phase === 'countdown'
        ? 'listening'
        : 'idle';
  const status = talking
    ? `${who.name} is asking…`
    : waiting
      ? `${who.name} is thinking about your answer…`
      : phase === 'asking'
        ? `${who.name} is about to ask…`
        : phase === 'recording'
          ? 'Listening'
          : `${who.name}, ${who.role.toLowerCase()}`;
  const tooShort = phase === 'recording' && seconds < 3;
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
          <div className="mock-interviewer">
            <div
              className={'mock-face' + (phase === 'recording' ? ' rec' : '')}
              style={
                phase === 'recording'
                  ? { boxShadow: `0 0 0 ${2 + level / 12}px #e2725b55` }
                  : undefined
              }
            >
              <InterviewerAvatar
                who={who.id}
                state={avatarState}
                mouth={mouth}
                synthetic={talking === 'synthetic'}
              />
            </div>
            <span className="mock-who" aria-live="polite">
              {status}
            </span>
          </div>
          {waiting ? (
            <div className="mock-wait" role="status">
              <LoaderCircle className="spin" size={18} />
              {current.index + 1 >= total
                ? 'Writing your debrief…'
                : 'Preparing the next question…'}
            </div>
          ) : !engaged ? (
            <div className="mock-engage">
              <p>
                {current.index === 0
                  ? `${who.name} will ask the question out loud. Recording starts ${MOCK_COUNTDOWN} seconds after the question, like in a real interview.`
                  : 'Your interview is still open. Continue where you left off.'}
              </p>
              <button type="button" className="button primary" onClick={engage}>
                <Mic size={16} /> {current.index === 0 ? 'Start interview' : 'Continue interview'}
              </button>
            </div>
          ) : (
            <>
              {current.basis && phase !== 'idle' && (
                <p className="mock-basis">
                  You said: <q>{current.basis}</q>
                </p>
              )}
              <p className="mock-question">“{current.question}”</p>
              {current.status === 'failed' && current.error && phase === 'idle' && (
                <p className="notice warning" role="alert">
                  {current.error}
                </p>
              )}
              <div className="mock-controls">
                {phase === 'countdown' ? (
                  <>
                    <span className="mock-countdown" role="timer" aria-live="assertive">
                      Recording in <strong>{Math.max(1, count)}</strong>
                    </span>
                    <button type="button" className="button primary" onClick={startRecording}>
                      <Mic size={16} /> Start now
                    </button>
                  </>
                ) : phase === 'recording' ? (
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
                ) : phase === 'asking' ? (
                  <button
                    type="button"
                    className="button ghost small"
                    onClick={() => {
                      stopTalking();
                      startCountdown();
                    }}
                  >
                    Skip to answer
                  </button>
                ) : (
                  <button type="button" className="button primary" onClick={startCountdown}>
                    <Mic size={16} /> Answer again
                  </button>
                )}
                {(phase === 'countdown' || (phase === 'idle' && current.status === 'failed')) && (
                  <button
                    type="button"
                    className="button ghost small"
                    onClick={() => ask(current.index, current.question, current.voice)}
                  >
                    <RotateCcw size={14} /> Repeat question
                  </button>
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
          <button type="button" className="mock-voice" onClick={toggleVoice} aria-pressed={voiceOn}>
            {voiceOn ? <Volume2 size={15} /> : <VolumeX size={15} />}
            {voiceOn ? 'Interviewer voice on' : 'Interviewer voice off'}
          </button>
          <h2>How it works</h2>
          <ol>
            <li>
              {who.name} asks the question. Recording starts {MOCK_COUNTDOWN} seconds later; answer
              as you would in the interview.
            </li>
            <li>Press Finish answer. {who.name} asks a follow-up about what you just said.</li>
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
  interviewer,
  withAudio,
  expiresAt,
}: {
  id: string;
  title: string;
  report: MockReport;
  interviewer: Interviewer;
  /** Answers whose recording is still stored (deleted after the retention period). */
  withAudio: Set<number>;
  expiresAt: string;
}) {
  const d = report.debrief;
  const audio = new Date(expiresAt) > new Date();
  const players = useRef(new Map<number, HTMLAudioElement>());
  const seek = (index: number, t: number) => {
    const el = players.current.get(index);
    if (!el) return;
    el.currentTime = Math.max(0, t - 0.2);
    void el.play().catch(() => {});
  };
  return (
    <>
      <Link className="rec-back" href="/mock-interview">
        <ArrowLeft size={15} />
        Mock interview
      </Link>
      <div className="report-head">
        <a className="report-download" href={`/api/mock/${id}/pdf`} download>
          <Download size={15} aria-hidden /> Download PDF
        </a>
        <h1 className="rec-title">{title}</h1>
        <p>
          Mock interview with {interviewer.name} · {report.turns.length}{' '}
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
                {n && <span className="panel-hint">{formatDuration(n.duration)}</span>}
              </div>
              <div className="mock-turn-body">
                {t.basis && (
                  <p className="mock-basis">
                    Because you said: <q>{t.basis}</q>
                  </p>
                )}
                <p className="mock-turn-q">“{t.question}”</p>
                {audio && withAudio.has(t.index) && (
                  <audio
                    ref={(el) => {
                      if (el) players.current.set(t.index, el);
                      else players.current.delete(t.index);
                    }}
                    controls
                    preload="none"
                    src={`/api/mock/${id}/media/${t.index}`}
                  />
                )}
                {n && (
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
                )}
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
                <details className="mock-transcript" open>
                  <summary>Transcript</summary>
                  <MockTranscript
                    words={t.words}
                    pauses={t.pauses}
                    restartCount={t.restartCount}
                    onSeek={
                      audio && withAudio.has(t.index) ? (time) => seek(t.index, time) : undefined
                    }
                  />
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
