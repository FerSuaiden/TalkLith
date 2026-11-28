export const MAX_BYTES = 24 * 1024 * 1024;
export const MAX_SECONDS = 180;
export const ANALYSIS_VERSION = '2.0';
export const proLimit = () =>
  Math.max(1, Math.min(200, Number(process.env.PRO_MONTHLY_ANALYSES) || 30));
/** Lifetime analyses on the free plan (default 2). Raise it for local testing with FREE_LIFETIME_ANALYSES. */
export const freeLimit = () => Math.max(1, Math.min(1000, Number(process.env.FREE_LIFETIME_ANALYSES) || 2));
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
