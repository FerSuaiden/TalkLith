export const MAX_BYTES = 24 * 1024 * 1024;
export const MAX_SECONDS = 180;
export const ANALYSIS_VERSION = '2.0';
export const proLimit = () =>
  Math.max(1, Math.min(200, Number(process.env.PRO_MONTHLY_ANALYSES) || 30));
/** Lifetime analyses on the free plan (default 2). Raise it for local testing with FREE_LIFETIME_ANALYSES. */
export const freeLimit = () => Math.max(1, Math.min(1000, Number(process.env.FREE_LIFETIME_ANALYSES) || 2));
/**
 * Distinct questions on the free plan (default 1): the free analyses are one question and its retry, so the free
 * experience is the practice loop itself. Raising FREE_LIFETIME_ANALYSES above 2 for local testing lifts this too,
 * unless FREE_QUESTION_LIMIT is set explicitly.
 */
export const freeQuestionLimit = () => {
  const v = Number(process.env.FREE_QUESTION_LIMIT);
  if (Number.isFinite(v) && v >= 1) return Math.min(1000, Math.floor(v));
  return freeLimit() > 2 ? freeLimit() : 1;
};
/** The free plan in words, for marketing and plan copy: "one question, answered twice". */
export function freeOffer() {
  const n = freeLimit();
  const q = freeQuestionLimit();
  const tries = n === 1 ? 'once' : n === 2 ? 'twice' : `up to ${n} times`;
  return q === 1
    ? { short: `one question, answered ${tries}`, line: `Answer one question ${tries}, with the full report` }
    : { short: `${n} free analyses`, line: `${n} analyses with the full report` };
}
export const retentionHours = () =>
  Math.max(1, Math.min(24, Number(process.env.RECORDING_RETENTION_HOURS) || 24));
export const origin = () => new URL(process.env.NEXTAUTH_URL || 'http://localhost:3000').origin;
/** Content feedback needs a language model key; audio analysis runs locally in the worker (Python). */
export const analysisReady = () => !!(process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY);
export const billingReady = () =>
  !!(
    process.env.STRIPE_SECRET_KEY &&
    process.env.STRIPE_PRICE_ID &&
    process.env.STRIPE_WEBHOOK_SECRET
  );
