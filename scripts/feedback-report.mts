/**
 * Summarizes thumbs up/down on reports: which parts of the feedback users find useful or wrong.
 * Usage: npx tsx scripts/feedback-report.mts [--csv]
 */
import 'dotenv/config';
import { db } from '../lib/db';

const votes = await db.feedbackVote.findMany({ orderBy: { createdAt: 'desc' } });
const groups = new Map<string, { up: number; down: number; examples: string[] }>();
for (const v of votes) {
  const [kind, id] = v.target.split(':');
  const key = id && kind !== 'inaccuracy' && kind !== 'keypoint' ? `${kind}:${id}` : kind;
  const g = groups.get(key) ?? { up: 0, down: 0, examples: [] };
  if (v.vote > 0) g.up++;
  else g.down++;
  const title = (v.context as { title?: string } | null)?.title;
  if (v.vote < 0 && title && g.examples.length < 3) g.examples.push(title);
  groups.set(key, g);
}
const rows = [...groups].sort((a, b) => b[1].down - a[1].down);
if (process.argv.includes('--csv')) {
  console.log('target,up,down,useful_share');
  for (const [k, g] of rows) console.log(`${k},${g.up},${g.down},${(g.up / (g.up + g.down)).toFixed(2)}`);
} else {
  console.log(`${votes.length} votes on ${new Set(votes.map((v) => v.sessionId)).size} reports\n`);
  for (const [k, g] of rows)
    console.log(`${k.padEnd(32)} 👍 ${String(g.up).padStart(3)}  👎 ${String(g.down).padStart(3)}  ${g.examples.length ? '· e.g. ' + g.examples.join(' | ') : ''}`);
}
await db.$disconnect();
