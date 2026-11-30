'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import type { FaceLandmarker } from '@mediapipe/tasks-vision';
import {
  ArrowLeft,
  ArrowRight,
  AudioLines,
  Camera,
  CheckCircle2,
  Clock3,
  Download,
  Focus,
  LoaderCircle,
  Mic,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Square,
  Target,
} from 'lucide-react';
import type { Exercise } from '@/lib/exercises';
import { MAX_BYTES, MAX_SECONDS } from '@/lib/config';
import { faceFeatures, summarizeGaze, type FaceSample } from '@/analysis/gaze';
import { formatDuration, Steps } from './ui';
import { ResendVerification } from './verify-banner';
type Stage = 'learn' | 'prepare' | 'ready' | 'countdown' | 'recording' | 'review' | 'uploading';
export function Recorder({
  exercise,
  analysisAvailable,
  remaining,
  focus = null,
  extraForm,
  prepSeconds = 30,
  pro = false,
  emailVerified = true,
}: {
  exercise: Exercise;
  analysisAvailable: boolean;
  remaining: number;
  /** The focus from the last report for this exercise, shown while preparing the next attempt. */
  focus?: { title: string; drill: string } | null;
  /** Extra multipart fields sent with the upload (Read & explain: briefingId, audience). */
  extraForm?: Record<string, string>;
  /** Preparation time before recording; 0 goes straight to "ready" (used after the reading step). */
  prepSeconds?: number;
  /** Pro users who run out see "renews next month" instead of an upgrade offer. */
  pro?: boolean;
  /** False until the emailed confirmation link is opened (when confirmation is required). */
  emailVerified?: boolean;
}) {
  const router = useRouter();
  const [stage, setStage] = useState<Stage>('learn');
  const [audioOnly, setAudioOnly] = useState(false);
  const [visualEnabled, setVisualEnabled] = useState(true);
  const [visualStatus, setVisualStatus] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [prep, setPrep] = useState(30);
  const [count, setCount] = useState(3);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [url, setUrl] = useState('');
  const [progress, setProgress] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
  const preview = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const poseTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const calibrationTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const pose = useRef<FaceLandmarker | null>(null);
  const frames = useRef<FaceSample[]>([]);
  const calibration = useRef<FaceSample[]>([]);
  const xhr = useRef<XMLHttpRequest | null>(null);
  const alive = useRef(true);
  const startTime = useRef(0);
  // remember the camera/audio mode and the eye-contact choice between sessions
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('talklith.recorder') || '{}');
      if (typeof saved.audioOnly === 'boolean') setAudioOnly(saved.audioOnly);
      if (typeof saved.eyeContact === 'boolean') setVisualEnabled(saved.eyeContact);
    } catch {
      /* ignore */
    }
  }, []);
  useEffect(() => {
    localStorage.setItem('talklith.recorder', JSON.stringify({ audioOnly, eyeContact: visualEnabled }));
  }, [audioOnly, visualEnabled]);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      stream.current?.getTracks().forEach((t) => t.stop());
      if (recorder.current?.state === 'recording') recorder.current.stop();
      if (timer.current) clearInterval(timer.current);
      if (poseTimer.current) clearInterval(poseTimer.current);
      if (calibrationTimer.current) clearInterval(calibrationTimer.current);
      pose.current?.close();
      xhr.current?.abort();
    };
  }, []);
  useEffect(() => {
    if (!blob) {
      setUrl('');
      return;
    }
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [blob]);
  useEffect(() => {
    if (
      preview.current &&
      stream.current &&
      ['prepare', 'ready', 'countdown', 'recording'].includes(stage)
    ) {
      preview.current.srcObject = stream.current;
      preview.current.play().catch(() => {});
    }
  }, [stage]);
  useEffect(() => {
    if (stage !== 'prepare') return;
    const id = setInterval(
      () =>
        setPrep((p) => {
          if (p <= 1) {
            setStage('ready');
            return 0;
          }
          return p - 1;
        }),
      1000,
    );
    return () => clearInterval(id);
  }, [stage]);
  useEffect(() => {
    if (!stream.current || !['prepare', 'ready', 'recording', 'countdown'].includes(stage)) return;
    let context: AudioContext | undefined;
    let raf = 0;
    try {
      context = new AudioContext();
      const source = context.createMediaStreamSource(stream.current);
      const analyser = context.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const data = new Uint8Array(analyser.fftSize);
      let last = 0;
      const draw = (now: number) => {
        analyser.getByteTimeDomainData(data);
        if (now - last > 120) {
          const rms = Math.sqrt(data.reduce((n, v) => n + ((v - 128) / 128) ** 2, 0) / data.length);
          setMicLevel(Math.min(100, rms * 450));
          last = now;
        }
        raf = requestAnimationFrame(draw);
      };
      raf = requestAnimationFrame(draw);
    } catch {}
    return () => {
      cancelAnimationFrame(raf);
      context?.close().catch(() => {});
    };
  }, [stage]);
  async function prepare() {
    setError('');
    setBusy(true);
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)
        throw new Error(
          'Your browser does not support recording here. Try a current version of Chrome, Edge, Firefox, or Safari over HTTPS or localhost.',
        );
      const media = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
        video: audioOnly
          ? false
          : { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 24, max: 30 } },
      });
      if (!alive.current) {
        media.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.current = media;
      if (visualEnabled && !audioOnly) {
        setVisualStatus('Preparing eye contact…');
        try {
          const { FilesetResolver, FaceLandmarker } = await import('@mediapipe/tasks-vision');
          const vision = await FilesetResolver.forVisionTasks('/mediapipe/wasm');
          const landmarker = await FaceLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: '/mediapipe/face_landmarker.task',
              delegate: 'CPU',
            },
            runningMode: 'VIDEO',
            numFaces: 1,
            minFaceDetectionConfidence: 0.6,
            minTrackingConfidence: 0.6,
          });
          if (!alive.current) {
            landmarker.close();
            return;
          }
          pose.current = landmarker;
          setVisualStatus('Eye contact ready. Look at the camera during the countdown.');
        } catch {
          setVisualStatus(
            'Eye contact unavailable in this browser. Voice and content feedback still work.',
          );
        }
      }
      setPrep(prepSeconds);
      setStage(prepSeconds > 0 ? 'prepare' : 'ready');
    } catch (e) {
      stream.current?.getTracks().forEach((t) => t.stop());
      stream.current = null;
      setError(
        e instanceof DOMException
          ? 'We couldn’t access your camera or microphone. Check browser permissions, or choose audio-only practice.'
          : e instanceof Error
            ? e.message
            : 'We couldn’t start your camera.',
      );
    } finally {
      if (alive.current) setBusy(false);
    }
  }
  function stop() {
    if (recorder.current?.state === 'recording') recorder.current.stop();
    if (timer.current) clearInterval(timer.current);
    if (poseTimer.current) clearInterval(poseTimer.current);
  }
  function startRecording() {
    if (!stream.current || !stream.current.getAudioTracks().some((t) => t.readyState === 'live')) {
      setStage('learn');
      setError('Your microphone disconnected. Reconnect it and try again.');
      return;
    }
    try {
      const types = audioOnly
        ? ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus']
        : ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/mp4'];
      const mimeType = types.find((t) => MediaRecorder.isTypeSupported(t));
      const instance = new MediaRecorder(stream.current, {
        ...(mimeType ? { mimeType } : {}),
        videoBitsPerSecond: 650000,
        audioBitsPerSecond: 64000,
      });
      recorder.current = instance;
      chunks.current = [];
      frames.current = [];
      setSeconds(0);
      startTime.current = Date.now();
      let size = 0;
      instance.ondataavailable = (e) => {
        if (e.data.size) {
          chunks.current.push(e.data);
          size += e.data.size;
          if (size > MAX_BYTES) {
            setError('The recording reached the 24 MB limit. Try a shorter response.');
            stop();
          }
        }
      };
      instance.onstop = () => {
        if (timer.current) clearInterval(timer.current);
        if (poseTimer.current) clearInterval(poseTimer.current);
        stream.current?.getTracks().forEach((t) => t.stop());
        stream.current = null;
        if (alive.current) {
          setBlob(new Blob(chunks.current, { type: instance.mimeType }));
          setStage('review');
        }
      };
      instance.onerror = () => {
        setError('Your browser interrupted recording. Please try again.');
        stop();
      };
      stream.current.getTracks().forEach((track) => {
        track.onended = () => {
          setError('Your recording device disconnected. Review what was captured or try again.');
          stop();
        };
      });
      instance.start(500);
      setStage('recording');
      timer.current = setInterval(() => {
        const elapsed = Math.floor((Date.now() - startTime.current) / 1000);
        setSeconds(Math.min(MAX_SECONDS, elapsed));
        if (elapsed >= MAX_SECONDS) stop();
      }, 200);
      if (calibrationTimer.current) clearInterval(calibrationTimer.current);
      if (pose.current && preview.current)
        poseTimer.current = sampleFace((s) => frames.current.push(s), () => (Date.now() - startTime.current) / 1000);
    } catch {
      setStage('ready');
      setError(
        'This browser could not start the recorder. Try audio-only mode or another browser.',
      );
    }
  }
  /** Samples face features every 250 ms from the live preview (eye contact; nothing leaves the device but a summary). */
  function sampleFace(push: (s: FaceSample) => void, now: () => number) {
    let lastTime = -1;
    return setInterval(() => {
      const video = preview.current;
      if (!pose.current || !video || video.readyState < 2 || video.currentTime === lastTime) return;
      lastTime = video.currentTime;
      const t = now();
      try {
        const lm = pose.current.detectForVideo(video, performance.now()).faceLandmarks[0];
        const f = lm ? faceFeatures(lm) : null;
        push(f ? { t, detected: true, ...f } : { t, detected: false });
      } catch {
        push({ t, detected: false });
      }
    }, 250);
  }
  useEffect(() => {
    if (stage !== 'countdown') return;
    const id = setInterval(() => setCount((c) => c - 1), 1000);
    // calibration: the speaker looks at the camera during the countdown
    calibration.current = [];
    if (pose.current) calibrationTimer.current = sampleFace((s) => calibration.current.push(s), () => 0);
    return () => {
      clearInterval(id);
      if (calibrationTimer.current) clearInterval(calibrationTimer.current);
    };
  }, [stage]);
  useEffect(() => {
    if (stage === 'countdown' && count <= 0)
      startRecording(); /* recorder reads the live stream refs */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count, stage]);
  function reset() {
    setBlob(null);
    setError('');
    setSeconds(0);
    pose.current?.close();
    pose.current = null;
    setVisualStatus('');
    setStage('learn');
  }
  function upload() {
    if (!blob) return;
    setError('');
    setStage('uploading');
    setProgress(0);
    const form = new FormData();
    form.append('recording', blob, 'recording.' + (blob.type.includes('mp4') ? 'mp4' : 'webm'));
    form.append('exerciseId', exercise.id);
    form.append('audioOnly', String(audioOnly));
    for (const [k, v] of Object.entries(extraForm ?? {})) form.append(k, v);
    if (frames.current.length)
      form.append('visual', JSON.stringify(summarizeGaze(calibration.current, frames.current)));
    const request = new XMLHttpRequest();
    xhr.current = request;
    request.open('POST', '/api/sessions');
    request.upload.onprogress = (e) => {
      if (e.lengthComputable) setProgress(Math.round((e.loaded / e.total) * 100));
    };
    request.onload = () => {
      try {
        const result = JSON.parse(request.responseText);
        if (request.status >= 400)
          throw new Error(result.error || 'Your upload could not be completed.');
        router.push('/sessions/' + result.id);
        router.refresh();
      } catch (e) {
        setStage('review');
        setError(e instanceof Error ? e.message : 'The server returned an unexpected response.');
      }
    };
    request.onerror = () => {
      setStage('review');
      setError('The connection was interrupted. Your recording is still available on this device.');
    };
    request.send(form);
  }
  const isLive = ['prepare', 'ready', 'countdown', 'recording'].includes(stage);
  const isExplain = exercise.id === 'read-and-explain';
  const back = isExplain ? { href: '/explain', label: 'Read & explain' } : { href: '/practice', label: 'All questions' };
  const outOfAnalyses = analysisAvailable && remaining <= 0;
  return (
    <>
      <Link className="rec-back" href={back.href}>
        <ArrowLeft size={15} />
        {back.label}
      </Link>
      <h1 className="rec-title">{exercise.title}</h1>
      <div className="recording-layout">
        <div className="recording-main">
          {stage === 'learn' ? (
            <section className="rec-start">
              <div className="question-card">
                <span className="question-label">{isExplain ? 'Your task' : 'The question'}</span>
                <p className="question-text">{isExplain ? exercise.prompt : `“${exercise.prompt}”`}</p>
                <span className="question-meta">
                  <Clock3 size={15} />
                  Aim for about {formatDuration(exercise.seconds)}
                  {prepSeconds > 0 ? `, after ${prepSeconds} seconds to think` : ''}
                </span>
              </div>
              {focus && (
                <div className="focus-strip">
                  <Target size={18} />
                  <div>
                    <strong>Your focus this time: {focus.title}</strong>
                    <span>{focus.drill}</span>
                  </div>
                </div>
              )}
              <div className="setup-row">
                <div className="mode-toggle" role="group" aria-label="Recording mode">
                  <button className={!audioOnly ? 'active' : ''} aria-pressed={!audioOnly} onClick={() => setAudioOnly(false)}>
                    <Camera size={15} />
                    Camera + audio
                  </button>
                  <button className={audioOnly ? 'active' : ''} aria-pressed={audioOnly} onClick={() => setAudioOnly(true)}>
                    <Mic size={15} />
                    Audio only
                  </button>
                </div>
                {audioOnly ? (
                  <p className="form-note">You still get voice and content feedback. Eye contact is not measured.</p>
                ) : (
                  <label className="checkbox-label">
                    <input type="checkbox" checked={visualEnabled} onChange={(e) => setVisualEnabled(e.target.checked)} />
                    <span>
                      Measure eye contact
                      <small>
                        Runs on your device. We only receive when you looked away or down, never face measurements. No emotion or
                        personality is inferred.
                      </small>
                    </span>
                  </label>
                )}
              </div>
              {outOfAnalyses && (
                <div className="notice warning">
                  <Sparkles size={17} />
                  <div>
                    <strong>{pro ? 'You’ve used this month’s analyses.' : 'You’ve used your free analyses.'}</strong>
                    <p>
                      You can still record and play it back.{' '}
                      {pro ? 'Feedback is available again when your billing month renews.' : 'Pro adds 30 analyses a month.'}
                    </p>
                    {!pro && (
                      <Link href="/settings#plan" className="button primary small">
                        Upgrade to Pro · $19.99/mo
                      </Link>
                    )}
                  </div>
                </div>
              )}
              <div className="start-row">
                <button className="button primary" disabled={busy} onClick={prepare}>
                  {busy ? (
                    <LoaderCircle className="spin" size={17} />
                  ) : (
                    <>
                      {prepSeconds > 0 ? 'Start practice' : 'Continue to recording'}
                      <ArrowRight size={17} />
                    </>
                  )}
                </button>
                <span className="form-note">
                  Your browser will ask for your {audioOnly ? 'microphone' : 'camera and microphone'}. The recording stays on this device until
                  you ask for feedback.
                </span>
              </div>
            </section>
          ) : (
            <>
              <div className={'camera-stage ' + (audioOnly ? 'audio-stage' : '')}>
                {isLive && !audioOnly && (
                  <video ref={preview} autoPlay muted playsInline className="camera-preview" />
                )}
                {isLive && audioOnly && (
                  <div className="audio-preview">
                    <div
                      className="audio-orb"
                      style={{ transform: `scale(${1 + micLevel / 180})` }}
                    >
                      <AudioLines size={56} strokeWidth={1} />
                    </div>
                    <h3>Your voice is the focus.</h3>
                    <p>
                      {stage === 'recording'
                        ? 'You’re recording. Take your time.'
                        : 'Your microphone is ready.'}
                    </p>
                  </div>
                )}
                {isLive && (
                  <>
                    <div className="camera-top">
                      <span className={'camera-pill ' + (stage === 'recording' ? 'recording' : '')}>
                        <i />
                        {stage === 'recording'
                          ? 'RECORDING'
                          : stage === 'prepare'
                            ? 'PREPARATION'
                            : 'READY WHEN YOU ARE'}
                      </span>
                      <span className="camera-pill">
                        <ShieldCheck size={12} />
                        Private practice
                      </span>
                    </div>
                    <div className="camera-bottom">
                      <div className="mic-indicator">
                        <Mic size={14} />
                        <div>
                          <i style={{ width: micLevel + '%' }} />
                        </div>
                      </div>
                      <span className="mono">
                        {stage === 'prepare' ? formatDuration(prep) : formatDuration(seconds)}
                        <span> / {stage === 'prepare' ? formatDuration(prepSeconds) : formatDuration(MAX_SECONDS)}</span>
                      </span>
                    </div>
                  </>
                )}
                {stage === 'countdown' && (
                  <div className="countdown-overlay" role="status" aria-live="assertive">
                    {Math.max(1, count)}
                    {pose.current && <small className="countdown-hint">Look at the camera</small>}
                  </div>
                )}
                {(stage === 'review' || stage === 'uploading') &&
                  url &&
                  (audioOnly ? (
                    <div className="audio-review">
                      <CheckCircle2 size={38} strokeWidth={1} />
                      <h3>Your response is ready.</h3>
                      <audio controls src={url} />
                    </div>
                  ) : (
                    <video className="playback-video" controls playsInline src={url} />
                  ))}
                {stage === 'uploading' && (
                  <div className="upload-overlay" role="status">
                    <LoaderCircle className="spin" size={27} />
                    <h3>
                      {progress === 100 ? 'Saving your session…' : 'Uploading your recording…'}
                    </h3>
                    <div className="progress-track">
                      <i style={{ width: progress + '%' }} />
                    </div>
                    <span>{progress}%</span>
                  </div>
                )}
              </div>
              <div className="recorder-controls">
                {stage === 'prepare' ? (
                  <>
                    <span>
                      <Clock3 size={15} />
                      {prep}s to organize your thoughts
                    </span>
                    <button className="button secondary small" onClick={() => setStage('ready')}>
                      I’m ready
                      <ArrowRight size={15} />
                    </button>
                  </>
                ) : stage === 'ready' ? (
                  <>
                    <span>{pose.current ? 'Look at the camera, then start.' : 'Start when you’re ready.'}</span>
                    <button
                      className="button primary small"
                      onClick={() => {
                        setCount(3);
                        setStage('countdown');
                      }}
                    >
                      <span className="record-button-dot" />
                      Start recording
                    </button>
                  </>
                ) : stage === 'recording' ? (
                  <>
                    <span>Suggested response: {formatDuration(exercise.seconds)}</span>
                    <button
                      className="button stop-button small"
                      disabled={seconds < 3}
                      onClick={stop}
                    >
                      <Square size={12} fill="currentColor" />
                      Finish recording
                    </button>
                  </>
                ) : stage === 'countdown' ? (
                  <span className="muted">Recording starts in a moment…</span>
                ) : (
                  <>
                    <button
                      onClick={reset}
                      disabled={stage === 'uploading'}
                      className="button ghost small"
                    >
                      <RotateCcw size={14} />
                      Try again
                    </button>
                    {url && (
                      <a
                        href={url}
                        download={
                          'talklith-' +
                          exercise.id +
                          (blob?.type.includes('mp4') ? '.mp4' : audioOnly ? '.webm' : '.webm')
                        }
                        className="button secondary small"
                      >
                        <Download size={14} />
                        Save recording
                      </a>
                    )}
                  </>
                )}
              </div>
              {visualStatus && isLive && (
                <p className="quiet-note visual-state">
                  <Focus size={12} />
                  {visualStatus}
                </p>
              )}
              {stage === 'review' && (
                <section className="submit-panel">
                  <h2>Get your feedback</h2>
                  <p>Play it back first if you like. Feedback takes about a minute: the one thing to fix, the moments behind it and a stronger version of your answer.</p>
                  {!analysisAvailable ? (
                    <div className="notice">
                      <ShieldCheck size={17} />
                      <div>
                        <strong>Recording and playback are ready.</strong>
                        <p>
                          AI analysis is not available in this environment yet. You can save your
                          recording or practice again.
                        </p>
                      </div>
                    </div>
                  ) : remaining <= 0 ? (
                    <div className="notice">
                      <SparklesIcon />
                      <div>
                        <strong>{pro ? 'You’ve used this month’s analyses.' : 'You’ve used your free analyses.'}</strong>
                        <p>
                          {pro
                            ? 'Feedback is available again when your billing month renews. You can still save this recording.'
                            : 'Pro gives you every question and 30 analyses a month. You can still save this recording.'}
                        </p>
                        {!pro && (
                          <Link href="/settings#plan" className="button primary small">
                            Upgrade to Pro · $19.99/mo <ArrowUpRightIcon />
                          </Link>
                        )}
                      </div>
                    </div>
                  ) : (
                    <>
                      {!emailVerified && (
                        <div className="notice warning">
                          <ShieldCheck size={17} />
                          <div>
                            <strong>Confirm your email first.</strong>
                            <p>
                              Open the link we emailed you, then come back to this tab and press Get my feedback. Your recording stays
                              here.
                            </p>
                            <ResendVerification />
                          </div>
                        </div>
                      )}
                      <button
                        className="button primary"
                        disabled={!blob || blob.size > MAX_BYTES || seconds < 3}
                        onClick={upload}
                      >
                        Get my feedback <ArrowUpRightIcon />
                      </button>
                      <span className="quiet-note credit-note">
                        {pro
                          ? `Uses 1 analysis · ${remaining} left this month`
                          : remaining === 1
                            ? 'This uses your last free analysis'
                            : `Uses 1 free analysis · ${remaining} left`}
                      </span>
                      <p className="quiet-note upload-note">
                        Stored privately and deleted within 24 hours. Only your transcript goes to our AI provider.{' '}
                        <Link href="/privacy">Privacy</Link>
                      </p>
                    </>
                  )}
                </section>
              )}
            </>
          )}
          {error && (
            <div className="error-message" role="alert">
              {error}
            </div>
          )}
        </div>
        <aside className="prompt-sidebar">
          {stage !== 'learn' && (
            <>
              <div className="prompt-card">
                <span className="label">{isExplain ? 'YOUR TASK' : 'THE QUESTION'}</span>
                <h2>{isExplain ? exercise.prompt : `“${exercise.prompt}”`}</h2>
                <div>
                  <Clock3 size={14} />
                  Aim for about {formatDuration(exercise.seconds)}
                </div>
              </div>
              {focus && (
                <div className="prompt-card focus-reminder">
                  <span className="label">YOUR FOCUS THIS TIME</span>
                  <h3>{focus.title}</h3>
                  <p>{focus.drill}</p>
                </div>
              )}
            </>
          )}
          <div className="how-card">
            <h2>How to answer</h2>
            <p>{exercise.intro}</p>
            <Steps text={exercise.framework} />
            <ol>
              {exercise.concepts.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ol>
            <details className="example-details">
              <summary>See an example answer</summary>
              <p>{exercise.example}</p>
              <span className="quiet-note">A starting point, not a script. Use your own experience.</span>
            </details>
          </div>
        </aside>
      </div>
    </>
  );
}
function ArrowUpRightIcon() {
  return <ArrowRight size={17} />;
}
function SparklesIcon() {
  return <Focus size={17} />;
}
