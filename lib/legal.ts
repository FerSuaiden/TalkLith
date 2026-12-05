/**
 * Version of the Terms of Service and Privacy Notice users accept once, at sign-up.
 * Bump it when either document changes materially: signed-in users are asked to review and accept again
 * (one screen, once), and uploads are refused until they do.
 */
export const TERMS_VERSION = '2026-11-30';

/** What acceptance covers, shown at sign-up and on the re-acceptance screen. */
export const CONSENT_POINTS = [
  'Recordings you submit are stored privately and deleted automatically within 24 hours.',
  'Your audio is transcribed and measured on Talklith’s own servers.',
  'Transcripts (not audio) are sent to our AI provider, Google Gemini or OpenAI, to generate feedback.',
  'Optional eye contact runs on your device; no face images or measurements are stored.',
  'We record how you use Talklith (for example, answers submitted) to improve it. No third-party trackers.',
];

export const hasAcceptedTerms = (u: { termsVersion: string | null }) => u.termsVersion === TERMS_VERSION;
