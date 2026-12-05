// Re-test of the app's interview coach (analysis/coach.ts) on the 12 planted-flaw answers (data/exp5_answers.json),
// after tailoring the checklist to the question. Run from the app folder: cp ... .c.mts && npx tsx .c.mts [runs]
import 'dotenv/config';
import { readFileSync, writeFileSync } from 'node:fs';
import { coachResponse, checkSet } from '@/analysis/coach';
import { getExercise } from '@/lib/exercises';

const R = '/projects/sandbox/talklith/research/';
const answers: { id: string; question: string; flaw: string; transcript: string }[] = JSON.parse(readFileSync(R + 'data/exp5_answers.json', 'utf8'));
const expected: Record<string, string[]> = {
  none: ['polish'],
  missing_result: ['result_stated'],
  no_specific_example: ['specific_example'],
  we_not_i: ['personal_ownership'],
  rambling_setup: ['concise_setup'],
  humblebrag_no_failure: ['genuine_reflection'],
  vague_result: ['result_specific'],
  generic_why: ['relevance_to_role'],
  life_story_irrelevant: ['answers_question', 'relevance_to_role'],
  blames_others: ['constructive_tone'],
};
const base = getExercise('a-challenge-you-solved')!;
const runs = Number(process.argv[2] || 2);
const rows: Record<string, unknown>[] = [];
let hits = 0;
for (let r = 1; r <= runs; r++)
  for (const a of answers) {
    const ex = { ...base, prompt: a.question };
    const c = await coachResponse(a.transcript, ex);
    const failed = c.checks.filter((k) => k.status === 'fail').map((k) => k.check);
    const top = a.flaw === 'none' && !failed.length ? 'polish' : c.topFix.check;
    const ok = expected[a.flaw].includes(top);
    hits += +ok;
    rows.push({ run: r, id: a.id, flaw: a.flaw, top, ok, failed, checks: checkSet(ex).map((k) => k.id) });
    console.log(`r${r} ${a.id} ${a.flaw.padEnd(22)} -> ${top.padEnd(18)} ${ok ? 'OK' : 'MISS'}  failed=${failed.join(',')}`);
  }
console.log('hits', hits, '/', runs * answers.length);
writeFileSync(R + 'results/coach_planted_v3.json', JSON.stringify({ hits, total: runs * answers.length, rows }, null, 1));
