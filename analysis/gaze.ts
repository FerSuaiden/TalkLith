import type { GazeSummary } from '@/lib/report';

/**
 * Eye-contact summary from MediaPipe Face Landmarker samples (runs in the browser).
 *
 * Validated on a real 720p laptop-webcam recording (research/REPORT.md, "Validação com as gravações do usuário"):
 *  - looking to the side: iris offset ~0.11 vs <0.02 at the camera; head-turn proxy ~0.11 vs <0.03
 *  - looking down at notes/keyboard: eyelid opening drops to ~54% of the calibrated value
 *  - camera vs centre of the screen is NOT separable at normal webcam resolution, so both count as "eye-contact area"
 * With these thresholds 98% of camera frames, 100% of side frames and 100% of keyboard frames were classified correctly.
 */
export type FaceSample = {
  /** seconds since recording start */
  t: number;
  detected: boolean;
  irisH?: number;
  eyeOpen?: number;
  headTurn?: number;
};

export type Landmark = { x: number; y: number };

export const GAZE_THRESHOLDS = { irisH: 0.045, headTurn: 0.06, eyeOpenRatio: 0.72, minIntervalSeconds: 1.0, mergeGapSeconds: 0.5 };

/** Features from the 478-point face mesh (indices from the MediaPipe Face Landmarker topology). */
export function faceFeatures(lm: Landmark[]): Omit<FaceSample, 't' | 'detected'> | null {
  if (!lm || lm.length < 478) return null;
  const eye = (iris: number, outer: number, inner: number, top: number, bottom: number) => {
    const w = lm[inner].x - lm[outer].x;
    const h = lm[bottom].y - lm[top].y;
    if (Math.abs(w) < 1e-6) return null;
    return { h: (lm[iris].x - (lm[outer].x + lm[inner].x) / 2) / w, open: h / Math.abs(w) };
  };
  const l = eye(468, 33, 133, 159, 145);
  const r = eye(473, 362, 263, 386, 374);
  const faceW = lm[454].x - lm[234].x;
  if (!l || !r || Math.abs(faceW) < 1e-6) return null;
  return {
    irisH: (l.h + r.h) / 2,
    eyeOpen: (l.open + r.open) / 2,
    headTurn: (lm[1].x - (lm[234].x + lm[454].x) / 2) / faceW,
  };
}

const median = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b);
  return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : NaN;
};

export function summarizeGaze(calibration: FaceSample[], samples: FaceSample[]): GazeSummary {
  const valid = samples.filter((s) => s.detected && s.irisH != null && s.eyeOpen != null && s.headTurn != null);
  const base = {
    source: 'mediapipe-face-browser' as const,
    sampleCount: Math.min(2000, samples.length),
    validSamples: Math.min(2000, valid.length),
    coverage: samples.length ? Math.round((valid.length / samples.length) * 100) / 100 : 0,
    calibrated: false,
    awayShare: 0,
    downShare: 0,
    intervals: [] as GazeSummary['intervals'],
    reason: null as string | null,
  };
  if (valid.length < 12 || base.coverage < 0.6)
    return { ...base, reason: 'Your face was not visible often enough to estimate eye contact. Sit facing the camera with your eyes in good light.' };
  const cal = calibration.filter((s) => s.detected && s.irisH != null && s.eyeOpen != null && s.headTurn != null);
  const ref = cal.length >= 4 ? cal : valid; // without calibration, assume the speaker mostly faces the camera
  const b = { irisH: median(ref.map((s) => s.irisH!)), eyeOpen: median(ref.map((s) => s.eyeOpen!)), headTurn: median(ref.map((s) => s.headTurn!)) };
  const T = GAZE_THRESHOLDS;
  const labelled = samples.map((s) => {
    if (!s.detected || s.irisH == null || s.eyeOpen == null || s.headTurn == null) return { t: s.t, kind: null as null | 'away' | 'down' | 'camera' };
    if (b.eyeOpen > 0 && s.eyeOpen / b.eyeOpen < T.eyeOpenRatio) return { t: s.t, kind: 'down' as const };
    if (Math.abs(s.irisH - b.irisH) > T.irisH || Math.abs(s.headTurn - b.headTurn) > T.headTurn) return { t: s.t, kind: 'away' as const };
    return { t: s.t, kind: 'camera' as const };
  });
  // runs of the same non-camera label; short blinks/glances are ignored
  const runs: { start: number; end: number; kind: 'away' | 'down' }[] = [];
  const step = samples.length > 1 ? Math.max(0.05, (samples[samples.length - 1].t - samples[0].t) / (samples.length - 1)) : 0.25;
  for (const s of labelled) {
    if (s.kind !== 'away' && s.kind !== 'down') continue;
    const last = runs[runs.length - 1];
    if (last && last.kind === s.kind && s.t - last.end <= T.mergeGapSeconds + step) last.end = s.t;
    else runs.push({ start: s.t, end: s.t, kind: s.kind });
  }
  const intervals = runs
    .map((r) => ({ ...r, end: r.end + step }))
    .filter((r) => r.end - r.start >= T.minIntervalSeconds)
    .map((r) => ({ start: Math.round(r.start * 10) / 10, end: Math.round(Math.min(200, r.end) * 10) / 10, kind: r.kind }));
  const total = valid.length * step || 1;
  const share = (kind: 'away' | 'down') =>
    Math.min(1, Math.round((intervals.filter((i) => i.kind === kind).reduce((a, i) => a + (i.end - i.start), 0) / total) * 100) / 100);
  return { ...base, calibrated: cal.length >= 4, awayShare: share('away'), downShare: share('down'), intervals: intervals.slice(0, 30) };
}
