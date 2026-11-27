import { afterAll, beforeAll, describe, it, expect } from 'vitest';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { probeMedia, extractAudio } from '@/analysis/media';
import { parseAcoustics } from '@/analysis/metrics';
let directory: string;
beforeAll(async () => {
  directory = await mkdtemp(path.join(tmpdir(), 'talklith-media-test-'));
  execFileSync('ffmpeg', [
    '-v',
    'error',
    '-f',
    'lavfi',
    '-i',
    'sine=frequency=440:duration=4',
    '-af',
    'apad=pad_dur=2',
    '-y',
    path.join(directory, 'tone.wav'),
  ]);
});
afterAll(async () => {
  await rm(directory, { recursive: true, force: true });
});
describe('real ffmpeg media processing (synthetic fixtures)', () => {
  it('measures duration and extracts bounded audio with low-energy observations', async () => {
    const result = await probeMedia(path.join(directory, 'tone.wav'));
    expect(result.duration).toBeCloseTo(6, 1);
    expect(result.hasVideo).toBe(false);
    const log = await extractAudio(
      path.join(directory, 'tone.wav'),
      path.join(directory, 'audio.mp3'),
    );
    const metrics = parseAcoustics(log, result.duration);
    expect(metrics.lowEnergySeconds).toBeGreaterThan(1.8);
    expect(metrics.meanVolumeDb).not.toBeNull();
  });
  it('rejects a non-media upload before reaching a provider', async () => {
    const file = path.join(directory, 'invalid.webm');
    await writeFile(file, 'not a recording');
    await expect(probeMedia(file)).rejects.toThrow();
  });
  it('rejects media longer than the server duration allowance', async () => {
    const file = path.join(directory, 'long.wav');
    execFileSync('ffmpeg', [
      '-v',
      'error',
      '-f',
      'lavfi',
      '-i',
      'anullsrc=r=8000:cl=mono',
      '-t',
      '182',
      '-y',
      file,
    ]);
    await expect(probeMedia(file)).rejects.toThrow('longer than three minutes');
  });
});
