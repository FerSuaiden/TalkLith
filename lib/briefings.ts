import data from '@/content/briefings.json';

/** Real reading material for "Read & explain" (English Wikipedia excerpts, CC BY-SA 4.0; see content/README.md). */
export type Briefing = {
  id: string;
  title: string;
  track: BriefingTrack;
  kicker: string;
  words: number;
  sections: { heading: string | null; paragraphs: string[] }[];
  mainIdea: string;
  keyPoints: { id: string; point: string; quote: string }[];
  source: { title: string; url: string; revisionId: number; license: string; licenseUrl: string; retrieved: string; note: string };
};
export type BriefingTrack = 'science' | 'business' | 'mind' | 'ideas';
/** 'general' is the only listener offered now; the others stay valid so older sessions and links still work. */
export type BriefingAudience = 'general' | 'friend' | 'kid' | 'manager';

export const briefings = data as Briefing[];
export const TRACKS: { id: BriefingTrack | 'all'; label: string }[] = [
  { id: 'all', label: 'Any topic' },
  { id: 'science', label: 'Science & technology' },
  { id: 'business', label: 'Business & economics' },
  { id: 'mind', label: 'Mind & behavior' },
  { id: 'ideas', label: 'Ideas & paradoxes' },
];
export const AUDIENCES: { id: BriefingAudience; label: string; short: string }[] = [
  { id: 'general', label: 'someone who has never heard of it', short: 'Anyone' },
  { id: 'friend', label: 'a smart friend who has never heard of it', short: 'A smart friend' },
  { id: 'kid', label: 'a curious 12-year-old', short: 'A 12-year-old' },
  { id: 'manager', label: 'a busy manager who wants the gist and why it matters', short: 'A busy manager' },
];
export const READING_SECONDS = 300;
export const EXPLAIN_EXERCISE_ID = 'read-and-explain';

export const getBriefing = (id: string | null | undefined) => briefings.find((b) => b.id === id);
export const audienceLabel = (a: BriefingAudience) => AUDIENCES.find((x) => x.id === a)?.label ?? AUDIENCES[0].label;
export const briefingText = (b: Briefing) => b.sections.flatMap((s) => (s.heading ? [s.heading, ...s.paragraphs] : s.paragraphs)).join('\n');
