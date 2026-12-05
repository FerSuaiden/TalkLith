import { execFile, spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { promisify } from 'node:util';
import { z } from 'zod';

const execFileAsync = promisify(execFile);

export const audioFeaturesSchema = z.object({
  version: z.literal(1),
  duration: z.number().positive(),
  words: z.array(z.object({ w: z.string(), t0: z.number(), t1: z.number(), p: z.number(), filler: z.boolean() })),
  speech: z.array(z.tuple([z.number(), z.number()])),
  pitch: z
    .object({
      median_hz: z.number(),
      sd_st: z.number(),
      range_st: z.number(),
      voiced_s: z.number(),
      windows: z.array(z.object({ t0: z.number(), t1: z.number(), sd: z.number().nullable() })),
    })
    .nullable(),
  timing: z.record(z.string(), z.number()),
  engine: z.record(z.string(), z.string()),
});
export type AudioFeatures = z.infer<typeof audioFeaturesSchema>;

export const pythonBin = () => process.env.TALKLITH_PYTHON || 'python3';
const script = () => path.join(process.cwd(), 'analysis', 'python', 'talklith_audio.py');
const REQUEST_TIMEOUT_MS = 10 * 60 * 1000;
const STARTUP_TIMEOUT_MS = 15 * 60 * 1000; // the first start may download the Whisper model (~1.6 GB)

/**
 * A long-lived Python process keeps Whisper loaded between analyses (loading it takes ~15 s, longer than
 * transcribing a typical answer). One request at a time; if the process dies or times out it is restarted on the
 * next request. Set TALKLITH_AUDIO_SERVER=false to spawn one process per analysis instead.
 */
class AudioServer {
  private child: ChildProcessWithoutNullStreams | null = null;
  private ready: Promise<void> | null = null;
  private pending = new Map<string, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();
  private queue: Promise<unknown> = Promise.resolve();

  private start() {
    const child = spawn(pythonBin(), [script(), '--serve'], { env: process.env, stdio: ['pipe', 'pipe', 'pipe'] });
    this.child = child;
    // never keep a worker alive just because the analyzer is idle
    child.unref();
    for (const s of [child.stdin, child.stdout, child.stderr]) (s as unknown as { unref?: () => void }).unref?.();
    child.stderr.resume();
    const lines = createInterface({ input: child.stdout });
    this.ready = new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Audio analyzer did not start in time')), STARTUP_TIMEOUT_MS);
      lines.on('line', (line) => {
        let msg: { ready?: boolean; id?: string; ok?: boolean; result?: unknown; error?: string };
        try {
          msg = JSON.parse(line);
        } catch {
          return; // library noise on stdout
        }
        if (msg.ready) {
          clearTimeout(timer);
          resolve();
          return;
        }
        const p = msg.id ? this.pending.get(msg.id) : undefined;
        if (!p) return;
        this.pending.delete(msg.id!);
        if (msg.ok) p.resolve(msg.result);
        else p.reject(new Error(msg.error || 'Audio analysis failed'));
      });
      child.once('exit', (code) => {
        clearTimeout(timer);
        reject(new Error('Audio analyzer exited during startup (' + code + ')'));
        for (const p of this.pending.values()) p.reject(new Error('Audio analyzer stopped (' + code + ')'));
        this.pending.clear();
        if (this.child === child) {
          this.child = null;
          this.ready = null;
        }
      });
      child.once('error', (e) => {
        clearTimeout(timer);
        reject(e);
      });
    });
    this.ready.catch(() => {});
  }

  private async run(wav: string) {
    if (!this.child) this.start();
    await this.ready;
    const id = randomUUID();
    const child = this.child!;
    return new Promise<unknown>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error('Audio analysis timed out'));
        this.stop(); // a stuck process is replaced on the next request
      }, REQUEST_TIMEOUT_MS);
      this.pending.set(id, {
        resolve: (v) => (clearTimeout(timer), resolve(v)),
        reject: (e) => (clearTimeout(timer), reject(e)),
      });
      child.stdin.write(JSON.stringify({ id, input: wav }) + '\n');
    });
  }

  analyze(wav: string) {
    const next = this.queue.then(() => this.run(wav));
    this.queue = next.catch(() => {});
    return next;
  }

  stop() {
    this.child?.kill();
    this.child = null;
    this.ready = null;
  }
}

let server: AudioServer | null = null;

async function oneShot(wav: string) {
  const { stdout } = await execFileAsync(pythonBin(), [script(), wav], { timeout: REQUEST_TIMEOUT_MS, maxBuffer: 16 * 1024 * 1024, env: process.env });
  return JSON.parse(stdout);
}

/** Whisper with fillers kept, Silero VAD and Praat pitch for a 16 kHz mono WAV. */
export async function extractAudioFeatures(wav: string): Promise<AudioFeatures> {
  if (process.env.TALKLITH_AUDIO_SERVER === 'false') return audioFeaturesSchema.parse(await oneShot(wav));
  server ??= new AudioServer();
  return audioFeaturesSchema.parse(await server.analyze(wav));
}

/** Stops the persistent analyzer (worker shutdown). */
export function stopAudioFeatures() {
  server?.stop();
  server = null;
}
