// Validation: run the product analysis on the opening 3 minutes of TED talks the audience rated best vs worst
// for communication (Longwinded + Confusing votes, from the public TED ratings dataset). Run from the app folder:
//   cp ../../research/scripts/ted_test.mts .t.mts && npx tsx .t.mts
// TED talks are CC BY-NC-ND 4.0: audio is used only for this internal evaluation and is not stored in the repository.
import 'dotenv/config';
import { execFile } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { promisify } from 'node:util';
import { extractAudioFeatures } from '@/analysis/audio-features';
import { chooseFocus, coachFix, findMoments, measureDelivery } from '@/analysis/delivery';
import { coachResponse } from '@/analysis/coach';
import { getExercise } from '@/lib/exercises';

const run = promisify(execFile);
const R = '/projects/sandbox/talklith/research/';
const AUDIO = R + 'data/ted_audio/';
mkdirSync(AUDIO, { recursive: true });
const sel: { group: string; title: string; speaker: string; url: string; year: number; comm_neg: number }[] = JSON.parse(readFileSync(R + 'results/ted_selection.json', 'utf8'));
const outPath = R + (process.env.TED_OUT || 'results/ted_results.json');
const out: Record<string, unknown> = existsSync(outPath) ? JSON.parse(readFileSync(outPath, 'utf8')) : {};
const base = getExercise('open-with-purpose')!;
const limit = Number(process.argv[2] || 99);
let done = 0;
for (const t of sel) {
  const key = t.url.split('/').pop()!;
  if (out[key] || done >= limit) continue;
  try {
    const wav = AUDIO + key + '.wav';
    if (!existsSync(wav)) {
      const html = await (await fetch(t.url, { headers: { 'user-agent': 'Mozilla/5.0' } })).text();
      const m = /https:\/\/hls\.ted\.com\/project_masters\/\d+\/manifest\.m3u8/.exec(html);
      if (!m) throw new Error('no HLS manifest');
      // skip the first 12 s (title card, applause), keep 3 minutes: the opening of the talk
      await run('ffmpeg', ['-v', 'error', '-y', '-ss', '12', '-i', m[0], '-map', '0:a:0', '-t', '180', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', wav], { timeout: 180000 });
    }
    const f = await extractAudioFeatures(wav);
    const { delivery, words } = measureDelivery(f, null);
    const transcript = words.map((w) => w.w).join(' ');
    const exercise = {
      ...base,
      prompt: `This is the opening (first three minutes) of a talk titled "${t.title}". Judge it as an opening: does it give the audience a reason to listen and make the main idea clear? It ends mid-talk, so do not penalize the missing ending.`,
    };
    const content = await coachResponse(transcript, exercise);
    out[key] = {
      ...t,
      delivery: { ...delivery, windows: undefined },
      moments: findMoments(delivery, words, null),
      focus: chooseFocus(coachFix(content), delivery, null),
      checks: content.checks.map((c) => ({ check: c.check, status: c.status, note: c.note })),
      topFix: { check: content.topFix.check, title: content.topFix.title },
      summary: content.summary,
      transcript,
    };
    writeFileSync(outPath, JSON.stringify(out, null, 1));
    done++;
    console.log(t.group.padEnd(4), key.slice(0, 45).padEnd(45), 'fillers/min', delivery.fillersPerMin, 'wpm', delivery.wpm, 'pitch', delivery.pitchSd, 'fails', content.checks.filter((c) => c.status === 'fail').length, '| focus', (out[key] as { focus: { key: string } }).focus.key);
  } catch (e) {
    console.log('skip', key, e instanceof Error ? e.message : e);
  }
}
