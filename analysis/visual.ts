import type { VisualSummary } from '@/lib/schemas';
export type Point = { x: number; y: number; visibility?: number };
export type PoseFrame = {
  nose: Point;
  leftShoulder: Point;
  rightShoulder: Point;
  leftWrist: Point;
  rightWrist: Point;
};
export function summarizePose(frames: (PoseFrame | null)[]): VisualSummary {
  const visible = (p: Point) =>
    p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1 && (p.visibility ?? 0) >= 0.7;
  const valid = frames.filter(
    (f): f is PoseFrame =>
      !!f &&
      [f.nose, f.leftShoulder, f.rightShoulder].every(visible) &&
      Math.hypot(f.leftShoulder.x - f.rightShoulder.x, f.leftShoulder.y - f.rightShoulder.y) > 0.08,
  );
  const base: VisualSummary = {
    source: 'mediapipe-pose-browser',
    sampleCount: frames.length,
    validSamples: valid.length,
    coverage: frames.length ? valid.length / frames.length : 0,
    shoulderTiltDegrees: null,
    noseDisplacement: null,
    wristTravel: null,
    reason: null,
  };
  if (valid.length < 10 || base.coverage < 0.7)
    return {
      ...base,
      reason:
        'Not enough clearly visible landmarks. Camera framing and visibility can limit this observation.',
    };
  const tilt = valid.map(
    (f) =>
      (Math.atan2(
        Math.abs(f.leftShoulder.y - f.rightShoulder.y),
        Math.abs(f.leftShoulder.x - f.rightShoulder.x),
      ) *
        180) /
      Math.PI,
  );
  const reference = valid.slice(0, 5);
  const baseline = reference.reduce((n, f) => n + f.nose.x, 0) / reference.length;
  const widths = valid.map((f) =>
    Math.hypot(f.leftShoulder.x - f.rightShoulder.x, f.leftShoulder.y - f.rightShoulder.y),
  );
  const displacement =
    valid.reduce((n, f, i) => n + Math.abs(f.nose.x - baseline) / widths[i], 0) / valid.length;
  let travel = 0;
  let wristPairs = 0;
  for (let i = 1; i < frames.length; i++) {
    const a = frames[i - 1],
      b = frames[i];
    if (
      !a ||
      !b ||
      ![
        a.leftWrist,
        a.rightWrist,
        b.leftWrist,
        b.rightWrist,
        a.leftShoulder,
        a.rightShoulder,
        b.leftShoulder,
        b.rightShoulder,
      ].every(visible)
    )
      continue;
    const width = Math.hypot(
      b.leftShoulder.x - b.rightShoulder.x,
      b.leftShoulder.y - b.rightShoulder.y,
    );
    if (width < 0.08) continue;
    travel +=
      (Math.hypot(a.leftWrist.x - b.leftWrist.x, a.leftWrist.y - b.leftWrist.y) +
        Math.hypot(a.rightWrist.x - b.rightWrist.x, a.rightWrist.y - b.rightWrist.y)) /
      (2 * width);
    wristPairs++;
  }
  return {
    ...base,
    shoulderTiltDegrees: Math.round((tilt.reduce((a, b) => a + b, 0) / tilt.length) * 10) / 10,
    noseDisplacement: Math.round(displacement * 100) / 100,
    wristTravel: wristPairs >= 10 ? Math.min(200, Math.round(travel * 100) / 100) : null,
  };
}
