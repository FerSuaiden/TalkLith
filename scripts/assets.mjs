import { mkdir, cp, writeFile, access, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
await mkdir('public/mediapipe', { recursive: true });
await cp('node_modules/@mediapipe/tasks-vision/wasm', 'public/mediapipe/wasm', { recursive: true });
// Face Landmarker (478 points incl. irises) for on-device eye contact. Pinned version, verified by checksum.
const models = [
  {
    file: 'public/mediapipe/face_landmarker.task',
    url: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
    sha256: '64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff',
  },
];
for (const m of models) {
  try {
    await access(m.file);
  } catch {
    const response = await fetch(m.url, { signal: AbortSignal.timeout(120000) });
    if (!response.ok) throw new Error('MediaPipe model download failed: ' + response.status);
    await writeFile(m.file, new Uint8Array(await response.arrayBuffer()));
  }
  const checksum = createHash('sha256').update(await readFile(m.file)).digest('hex');
  if (checksum !== m.sha256)
    throw new Error('MediaPipe model checksum mismatch for ' + m.file + '. Remove public/mediapipe and rerun npm run setup.');
}
console.log('MediaPipe WASM and Face Landmarker model prepared locally.');
