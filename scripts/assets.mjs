import { mkdir, cp, writeFile, access, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
await mkdir('public/mediapipe', { recursive: true });
await cp('node_modules/@mediapipe/tasks-vision/wasm', 'public/mediapipe/wasm', { recursive: true });
const model = 'public/mediapipe/pose_landmarker_lite.task';
try {
  await access(model);
} catch {
  const url =
    'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
  const response = await fetch(url, { signal: AbortSignal.timeout(120000) });
  if (!response.ok) throw new Error('MediaPipe model download failed: ' + response.status);
  await writeFile(model, new Uint8Array(await response.arrayBuffer()));
}
const checksum = createHash('sha256')
  .update(await readFile(model))
  .digest('hex');
if (checksum !== '59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a') {
  throw new Error(
    'MediaPipe model checksum mismatch. Remove public/mediapipe and rerun npm run setup.',
  );
}
console.log('MediaPipe WASM and Pose Landmarker model prepared locally.');
