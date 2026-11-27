import { RecordingError } from './errors';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { MAX_SECONDS } from '@/lib/config';
const execFileAsync = promisify(execFile);
export async function probeMedia(file: string) {
  const { stdout } = await execFileAsync(
    'ffprobe',
    ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', file],
    { timeout: 20000, maxBuffer: 1024 * 1024 },
  );
  const data = JSON.parse(stdout) as {
    streams: { codec_type: string; duration?: string }[];
    format: { duration?: string };
  };
  if (!data.streams.some((s) => s.codec_type === 'audio'))
    throw new RecordingError(
      'The recording does not contain an audio track. Check your microphone and try again.',
    );
  let duration = Number(
    data.format.duration || data.streams.find((s) => s.codec_type === 'audio')?.duration,
  );
  // MediaRecorder WebM may omit duration. Decode a bounded audio stream to measure it.
  if (!Number.isFinite(duration) || duration <= 0) {
    const { stdout: progress } = await execFileAsync(
      'ffmpeg',
      [
        '-nostdin',
        '-v',
        'error',
        '-i',
        file,
        '-map',
        '0:a:0',
        '-t',
        String(MAX_SECONDS + 1),
        '-f',
        'null',
        '-',
        '-progress',
        'pipe:1',
      ],
      { timeout: 45000, maxBuffer: 1024 * 1024 },
    );
    const times = [...progress.matchAll(/out_time_us=(\d+)/g)];
    duration = times.length ? Number(times[times.length - 1][1]) / 1000000 : NaN;
  }
  if (!Number.isFinite(duration) || duration < 3)
    throw new RecordingError('Record at least three seconds of speech before submitting.');
  if (duration > MAX_SECONDS + 0.5)
    throw new RecordingError(
      'This recording is longer than three minutes. Please record a shorter response.',
    );
  return { duration, hasVideo: data.streams.some((s) => s.codec_type === 'video') };
}
export async function extractAudio(file: string, target: string) {
  const { stderr } = await execFileAsync(
    'ffmpeg',
    [
      '-nostdin',
      '-y',
      '-i',
      file,
      '-map',
      '0:a:0',
      '-vn',
      '-t',
      String(MAX_SECONDS),
      '-ac',
      '1',
      '-ar',
      '16000',
      '-af',
      'silencedetect=noise=-35dB:d=0.5,volumedetect',
      '-c:a',
      'libmp3lame',
      '-b:a',
      '64k',
      target,
    ],
    { timeout: 60000, maxBuffer: 4 * 1024 * 1024 },
  );
  return stderr;
}
