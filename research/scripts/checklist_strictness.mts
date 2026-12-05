// Checklist strictness test for the interview coach (analysis/coach.ts), measured in both directions:
//  - lenient traps (data/checklist_strictness.json): answers that sound fine but miss a check (a title instead of an
//    action, "it made me grow" as the result, "I'll gain experience" as relevance) must FAIL those checks;
//  - planted flaws (data/exp5_answers.json): the planted check must fail;
//  - strong answers (the 3 "none" answers of exp5 plus the good controls): no check should fail;
//  - with 2+ runs, how often the same answer gets the same status (pass / partial / fail) again.
// "partial" is the middle level ("could be stronger"): a trap check counts as caught only when it fails.
// Needs the database (the language-model budget guard) and GEMINI_API_KEY. Run from the app folder:
//   devdb/with-db.sh npx tsx research/scripts/checklist_strictness.mts <label> [runs=2]   (ONLY=s01,s08 to run some cases)
import 'dotenv/config';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { coachResponse, checkSet } from '@/analysis/coach';
import { getExercise } from '@/lib/exercises';

type Case = { id: string; kind: string; question: string; transcript: string; expect_fail: string[]; expect_pass: string[]; expect_not_pass?: string[]; top_ok?: string[] };
const D = new URL('../data/', import.meta.url).pathname;
const label = process.argv[2] || 'run';
const runs = Number(process.argv[3] || 2);
const traps: Case[] = JSON.parse(readFileSync(D + 'checklist_strictness.json', 'utf8'));
const planted: { id: string; question: string; flaw: string; transcript: string }[] = JSON.parse(readFileSync(D + 'exp5_answers.json', 'utf8'));
const PLANTED: Record<string, string[]> = {
  missing_result: ['result_stated'], no_specific_example: ['specific_example'], we_not_i: ['personal_ownership'],
  rambling_setup: ['concise_setup'], humblebrag_no_failure: ['genuine_reflection'], vague_result: ['result_specific'],
  generic_why: ['relevance_to_role'], life_story_irrelevant: ['answers_question', 'relevance_to_role'], blames_others: ['constructive_tone'],
};
// Top fixes that are also right: a "tell me about a time" answer with only general views fails answers_question by its
// definition, and answers_question comes first in the priority order. The planted check must still fail.
const ALSO_TOP: Record<string, string[]> = { no_specific_example: ['answers_question'], humblebrag_no_failure: ['answers_question'] };
const only = process.env.ONLY?.split(',');
const cases: Case[] = [
  ...traps,
  ...planted.map((a) => ({
    id: a.id, kind: a.flaw === 'none' ? 'good_control' : 'planted', question: a.question, transcript: a.transcript,
    expect_fail: a.flaw === 'none' ? [] : PLANTED[a.flaw], expect_pass: [], top_ok: [...(PLANTED[a.flaw] ?? []), ...(ALSO_TOP[a.flaw] ?? [])],
  })),
].filter((c) => !only || only.includes(c.id));
const base = getExercise('a-challenge-you-solved')!;
type Row = { run: number; id: string; kind: string; status: Record<string, string>; top: string; [k: string]: unknown };
// results are saved after every answer, and a rerun with the same label continues where it stopped
const outPath = new URL(`../results/checklist_strictness_${label}.json`, import.meta.url).pathname;
const rows: Row[] = existsSync(outPath) ? JSON.parse(readFileSync(outPath, 'utf8')).rows : [];
for (let r = 1; r <= runs; r++)
  for (const c of cases) {
    if (rows.some((x) => x.run === r && x.id === c.id)) continue;
    const ex = { ...base, prompt: c.question };
    // free Gemini keys allow 15 requests a minute and each case makes 2-3 calls: pace, and wait out any 429 or 5xx
    let out: Awaited<ReturnType<typeof coachResponse>> | null = null;
    for (let attempt = 0; !out; attempt++) {
      try {
        out = await coachResponse(c.transcript, ex);
      } catch (e) {
        if (attempt >= 5 || !(e as { retryable?: boolean }).retryable) throw e;
        await new Promise((ok) => setTimeout(ok, 60000));
      }
    }
    await new Promise((ok) => setTimeout(ok, Number(process.env.PACE_MS || 13000)));
    const status = Object.fromEntries(out.checks.map((k) => [k.check, k.status]));
    rows.push({ run: r, id: c.id, kind: c.kind, question: c.question, transcript: c.transcript, status, top: out.topFix.check, checks: out.checks.map((k) => ({ check: k.check, status: k.status, evidence: k.evidence, note: k.note })) });
    writeFileSync(outPath, JSON.stringify({ summary: null, rows }, null, 1));
    const flagged = Object.entries(status).filter(([, v]) => v === 'fail' || v === 'partial').map(([k, v]) => `${k}${v === 'partial' ? '~' : ''}`);
    console.log(`r${r} ${c.id} ${c.kind.padEnd(13)} top ${out.topFix.check.padEnd(18)} not passed: ${flagged.join(', ') || '-'}`);
  }

const n = { trapFail: 0, trapFlag: 0, trapTotal: 0, keep: 0, keepTotal: 0, weak: 0, weakTotal: 0, planted: 0, plantedTop: 0, plantedTotal: 0, goodFail: 0, goodPartial: 0, goodChecks: 0, goodNoFail: 0, goodClean: 0, goodAnswers: 0 };
for (const row of rows) {
  const c = cases.find((x) => x.id === row.id);
  if (!c || row.run > runs) continue;
  const ids = checkSet({ ...base, prompt: c.question }).map((k) => k.id);
  const is = (k: string, ...v: string[]) => v.includes(row.status[k]);
  const keep = c.expect_pass.filter((k) => ids.includes(k));
  n.keep += keep.filter((k) => is(k, 'pass')).length; n.keepTotal += keep.length;
  const weak = (c.expect_not_pass ?? []).filter((k) => ids.includes(k));
  n.weak += weak.filter((k) => is(k, 'fail', 'partial')).length; n.weakTotal += weak.length;
  if (c.kind === 'lenient_trap') {
    const want = c.expect_fail.filter((k) => ids.includes(k));
    n.trapFail += want.filter((k) => is(k, 'fail')).length; n.trapFlag += want.filter((k) => is(k, 'fail', 'partial')).length; n.trapTotal += want.length;
  } else if (c.kind === 'planted') {
    n.planted += +c.expect_fail.some((k) => is(k, 'fail')); n.plantedTotal += 1; n.plantedTop += +(c.top_ok ?? c.expect_fail).includes(row.top);
  } else {
    const failed = ids.filter((k) => is(k, 'fail')).length, partial = ids.filter((k) => is(k, 'partial')).length;
    n.goodFail += failed; n.goodPartial += partial; n.goodChecks += ids.length; n.goodAnswers += 1;
    n.goodNoFail += +(failed === 0); n.goodClean += +(failed + partial === 0);
  }
}
// run-to-run agreement: the same answer and check, compared between run 1 and each later run
let same = 0, compared = 0, passFail = 0;
for (const a of rows.filter((x) => x.run === 1))
  for (const b of rows.filter((x) => x.run > 1 && x.run <= runs && x.id === a.id))
    for (const k of Object.keys(a.status)) {
      if (!(k in b.status)) continue;
      compared++;
      same += +(a.status[k] === b.status[k]);
      passFail += +([a.status[k], b.status[k]].sort().join() === 'fail,pass');
    }
const pct = (a: number, b: number) => (b ? `${a}/${b} (${Math.round((100 * a) / b)}%)` : '-');
const summary = {
  label, runs,
  lenient_traps_failed: pct(n.trapFail, n.trapTotal),
  lenient_traps_failed_or_partial: pct(n.trapFlag, n.trapTotal),
  weak_points_not_passed: pct(n.weak, n.weakTotal),
  correct_passes_kept: pct(n.keep, n.keepTotal),
  planted_flaw_failed: pct(n.planted, n.plantedTotal),
  planted_flaw_is_top_fix: pct(n.plantedTop, n.plantedTotal),
  strong_answers_with_no_failed_check: pct(n.goodNoFail, n.goodAnswers),
  strong_answers_all_pass: pct(n.goodClean, n.goodAnswers),
  strong_answers_false_fail_rate: pct(n.goodFail, n.goodChecks),
  strong_answers_partial_rate: pct(n.goodPartial, n.goodChecks),
  same_status_between_runs: pct(same, compared),
  pass_fail_swaps_between_runs: pct(passFail, compared),
};
console.log(JSON.stringify(summary, null, 1));
writeFileSync(outPath, JSON.stringify({ summary, rows }, null, 1));
