/**
 * Builds content/briefings.json: real reading material for the "Read & explain" mode.
 *
 * Source: English Wikipedia (CC BY-SA 4.0), verbatim excerpts cut at section boundaries to ~5 minutes of reading.
 * The text is never rewritten by a model (no invented facts). A language model only proposes the main idea and
 * 4-5 key points, each tied to an exact quote that is verified against the excerpt; topics that fail are skipped.
 *
 * Usage: npx tsx scripts/build-briefings.mts   (needs GEMINI_API_KEY or OPENAI_API_KEY)
 */
import 'dotenv/config';
import { readFile, writeFile } from 'node:fs/promises';
import { z } from 'zod';
import { generateStructured } from '../lib/llm';

const TRACKS: Record<string, string[]> = {
  science: ['Placebo', 'CRISPR gene editing', 'Black hole', 'Plate tectonics', 'Antimicrobial resistance', "Moore's law", 'Public-key cryptography', 'Photosynthesis', 'Greenhouse effect', 'Large language model', 'Herd immunity', 'Circadian rhythm'],
  business: ['Opportunity cost', 'Inflation', 'Network effect', 'Sunk cost', 'Compound interest', 'Tragedy of the commons', 'Comparative advantage', 'Price elasticity of demand', 'Economies of scale', 'Moral hazard', 'Minimum viable product', "Goodhart's law"],
  mind: ['Confirmation bias', 'Dunning–Kruger effect', 'Spacing effect', 'Anchoring effect', 'Cognitive dissonance', 'Bystander effect', 'Survivorship bias', 'Hindsight bias', 'Loss aversion', 'Flow (psychology)', 'Impostor syndrome', 'Planning fallacy'],
  ideas: ['Lindy effect', 'Base rate fallacy', "Occam's razor", 'Streisand effect', 'Perverse incentive', 'Pareto principle', "Prisoner's dilemma", "Simpson's paradox", 'Butterfly effect', "Chesterton's fence", 'Peter principle', 'Hanlon\'s razor'],
};
const SKIP = /^(see also|references|notes|further reading|external links|bibliography|sources|citations|footnotes|in popular culture|gallery|works cited)$/i;
const TARGET = { min: 550, max: 850 };
const UA = 'TalklithBriefingBuilder/1.0 (educational speaking practice)';

type Section = { heading: string | null; paragraphs: string[] };

async function fetchArticle(title: string) {
  const url = new URL('https://en.wikipedia.org/w/api.php');
  Object.entries({ action: 'query', prop: 'extracts|info', inprop: 'url', explaintext: '1', exsectionformat: 'wiki', redirects: '1', format: 'json', formatversion: '2', titles: title }).forEach(([k, v]) => url.searchParams.set(k, v));
  let body = '';
  for (let attempt = 0; attempt < 4; attempt++) {
    const r = await fetch(url, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(30000) });
    body = await r.text();
    if (r.ok && body.startsWith('{')) break;
    await new Promise((res) => setTimeout(res, 20000 * (attempt + 1))); // Wikipedia rate limit
  }
  const page = JSON.parse(body).query.pages[0];
  return { title: page.title as string, url: page.fullurl as string, revisionId: page.lastrevid as number, extract: page.extract as string };
}

function excerpt(extract: string): { sections: Section[]; words: number } {
  const sections: Section[] = [{ heading: null, paragraphs: [] }];
  let skipping = false;
  let depth = 0;
  for (const raw of extract.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const h = /^(=+)\s*(.+?)\s*=+$/.exec(line);
    if (h) {
      const level = h[1].length;
      if (skipping && level > depth) continue;
      skipping = SKIP.test(h[2]);
      depth = level;
      if (!skipping) sections.push({ heading: h[2], paragraphs: [] });
      continue;
    }
    if (!skipping && line.split(' ').length >= 8) sections[sections.length - 1].paragraphs.push(line.replace(/\s+/g, ' '));
  }
  const kept: Section[] = [];
  let words = 0;
  for (const s of sections.filter((x) => x.paragraphs.length)) {
    const paras: string[] = [];
    for (const p of s.paragraphs) {
      const n = p.split(' ').length;
      if (words + n > TARGET.max && words >= TARGET.min) break;
      paras.push(p);
      words += n;
    }
    if (paras.length) kept.push({ heading: s.heading, paragraphs: paras });
    if (words >= TARGET.min && words + 60 > TARGET.max) break;
  }
  return { sections: kept, words };
}

const pointsSchema = z.object({
  main_idea: z.string(),
  key_points: z.array(z.object({ point: z.string(), quote: z.string() })).min(3).max(5),
  kicker: z.string().describe('A short, intriguing one-line teaser question for the topic card.'),
});

async function keyPoints(title: string, text: string) {
  return generateStructured({
    schema: pointsSchema,
    name: 'briefing_points',
    system:
      'You prepare reading material for a speaking exercise: the reader reads the TEXT for five minutes and then explains the topic aloud. ' +
      'Write main_idea as one plain-English sentence a listener must understand. Then list the 4 or 5 most important key points a good ' +
      'explanation should cover, in plain English, each with "quote": an EXACT, contiguous substring copied from TEXT (10-30 words) that supports ' +
      'it. Use only the TEXT. Write kicker as a short teaser question (max 12 words).',
    user: `TITLE: ${title}\n\nTEXT:\n${text}`,
    maxOutputTokens: 1500,
  });
}

const slug = (t: string) => t.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-');

const out: ({ id: string; title: string } & Record<string, unknown>)[] = JSON.parse(await readFile('content/briefings.json', 'utf8').catch(() => '[]'));
const done = new Set(out.map((b) => b.title));
const today = new Date().toISOString().slice(0, 10);
for (const [track, titles] of Object.entries(TRACKS)) {
  for (const t of titles) {
    try {
      if (done.has(t) || out.some((b) => slug(b.title) === slug(t))) continue;
      await new Promise((res) => setTimeout(res, 2500));
      const a = await fetchArticle(t);
      const { sections, words } = excerpt(a.extract);
      if (words < 350) {
        console.log('skip (too short)', t, words);
        continue;
      }
      const text = sections.map((s) => s.paragraphs.join('\n')).join('\n');
      const kp = await keyPoints(a.title, text);
      const points = kp.key_points.filter((p) => p.quote.split(' ').length >= 5 && text.includes(p.quote));
      if (points.length < 3) {
        console.log('skip (unverifiable points)', t, points.length);
        continue;
      }
      out.push({
        id: slug(a.title),
        title: a.title,
        track,
        kicker: kp.kicker,
        words,
        sections,
        mainIdea: kp.main_idea,
        keyPoints: points.map((p, i) => ({ id: 'k' + (i + 1), point: p.point, quote: p.quote })),
        source: { title: a.title, url: a.url, revisionId: a.revisionId, license: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/', retrieved: today, note: 'Excerpt; later sections omitted.' },
      });
      await writeFile('content/briefings.json', JSON.stringify(out, null, 1) + '\n');
      console.log('ok', track, a.title, words, 'words', points.length, 'points');
    } catch (e) {
      console.log('skip (error)', t, e instanceof Error ? e.message : e);
    }
  }
}
await writeFile('content/briefings.json', JSON.stringify(out, null, 1) + '\n');

console.log('wrote', out.length, 'briefings');
