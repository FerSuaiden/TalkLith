// Checklist strictness test for the interview coach (analysis/coach.ts), measured in both directions:
//  - lenient traps (data/checklist_strictness.json): answers that sound fine but miss a check (a title instead of an
//    action, "it made me grow" as the result, "I'll gain experience" as relevance) must FAIL those checks;
//  - planted flaws (data/exp5_answers.json): the planted check must fail;
//  - strong answers (the 3 "none" answers of exp5 plus the good control s05): no check should fail.
// Needs the database (the language-model budget guard) and GEMINI_API_KEY. Run from the app folder:
//   devdb/with-db.sh npx tsx research/scripts/checklist_strictness.mts <label> [runs=2]
import 'dotenv/config';
import { readFileSync, writeFileSync } from 'node:fs';
import { coachResponse, checkSet } from '@/analysis/coach';
import { getExercise } from '@/lib/exercises';

type Case = { id: string; kind: string; question: string; transcript: string; expect_fail: string[]; expect_pass: string[]; top_ok?: string[] };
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
const cases: Case[] = [
  ...traps,
  ...planted.map((a) => ({
    id: a.id, kind: a.flaw === 'none' ? 'good_control' : 'planted', question: a.question, transcript: a.transcript,
    expect_fail: a.flaw === 'none' ? [] : PLANTED[a.flaw], expect_pass: [], top_ok: [...(PLANTED[a.flaw] ?? []), ...(ALSO_TOP[a.flaw] ?? [])],
  })),
];
const base = getExercise('a-challenge-you-solved')!;
const rows: Record<string, unknown>[] = [];
const score = { trapFails: 0, trapFailsTotal: 0, trapPasses: 0, trapPassesTotal: 0, planted: 0, plantedTotal: 0, plantedTop: 0, goodFalseFails: 0, goodChecks: 0, goodAnswersClean: 0, goodAnswers: 0 };
for (let r = 1; r <= runs; r++)
  for (const c of cases) {
    const ex = { ...base, prompt: c.question };
    const ids = checkSet(ex).map((k) => k.id);
    // free Gemini keys allow 15 requests a minute and each case makes 2-3 calls: pace, and wait out any 429
    let out: Awaited<ReturnType<typeof coachResponse>> | null = null;
    for (let attempt = 0; !out; attempt++) {
      try {
        out = await coachResponse(c.transcript, ex);
      } catch (e) {
        if (attempt >= 5 || !String((e as Error).message).includes('429')) throw e;
        await new Promise((ok) => setTimeout(ok, 60000));
      }
    }
    await new Promise((ok) => setTimeout(ok, Number(process.env.PACE_MS || 13000)));
    const failed = out.checks.filter((k) => k.status === 'fail').map((k) => k.check);
    const passed = out.checks.filter((k) => k.status === 'pass').map((k) => k.check);
    let verdict = '';
    if (c.kind === 'lenient_trap') {
      const want = c.expect_fail.filter((k) => ids.includes(k));
      const got = want.filter((k) => failed.includes(k));
      score.trapFails += got.length; score.trapFailsTotal += want.length;
      const keep = c.expect_pass.filter((k) => ids.includes(k));
      score.trapPasses += keep.filter((k) => passed.includes(k)).length; score.trapPassesTotal += keep.length;
      verdict = `caught ${got.length}/${want.length}` + (keep.length ? `, kept ${keep.filter((k) => passed.includes(k)).length}/${keep.length} passes` : '');
    } else if (c.kind === 'planted') {
      const hit = c.expect_fail.some((k) => failed.includes(k));
      score.planted += +hit; score.plantedTotal += 1; score.plantedTop += +(c.top_ok ?? c.expect_fail).includes(out.topFix.check);
      verdict = hit ? `planted flaw failed (top ${out.topFix.check})` : `MISSED planted flaw (top ${out.topFix.check})`;
    } else {
      const keep = c.expect_pass.filter((k) => ids.includes(k));
      const missedKeep = keep.filter((k) => !passed.includes(k));
      score.goodFalseFails += failed.length; score.goodChecks += ids.length; score.goodAnswers += 1; score.goodAnswersClean += +(failed.length === 0);
      verdict = failed.length ? `false fails: ${failed.join(',')}` : 'clean' + (missedKeep.length ? ` (not passed: ${missedKeep.join(',')})` : '');
    }
    rows.push({ run: r, id: c.id, kind: c.kind, failed, passed, top: out.topFix.check, checks: out.checks.map((k) => ({ check: k.check, status: k.status, evidence: k.evidence, note: k.note })) });
    console.log(`r${r} ${c.id} ${c.kind.padEnd(13)} ${verdict}`);
  }
const pct = (a: number, b: number) => (b ? `${a}/${b} (${Math.round((100 * a) / b)}%)` : '-');
const summary = {
  label, runs,
  lenient_traps_caught: pct(score.trapFails, score.trapFailsTotal),
  lenient_traps_correct_passes_kept: pct(score.trapPasses, score.trapPassesTotal),
  planted_flaw_failed: pct(score.planted, score.plantedTotal),
  planted_flaw_is_top_fix: pct(score.plantedTop, score.plantedTotal),
  strong_answers_with_no_failed_check: pct(score.goodAnswersClean, score.goodAnswers),
  strong_answers_false_fail_rate: pct(score.goodFalseFails, score.goodChecks),
};
console.log(JSON.stringify(summary, null, 1));
writeFileSync(new URL(`../results/checklist_strictness_${label}.json`, import.meta.url).pathname, JSON.stringify({ summary, rows }, null, 1));
