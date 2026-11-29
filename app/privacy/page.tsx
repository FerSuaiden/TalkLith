import Link from 'next/link';
import { Brand } from '@/components/brand';
export const metadata = { title: 'Privacy notice' };
export default function Privacy() {
  return (
    <main className="legal-page container" id="main">
      <Brand />
      <span className="eyebrow">YOUR DATA, WITH INTENTION</span>
      <h1>Privacy notice</h1>
      <p>Product implementation notice · November 8, 2026</p>
      <h2>What Talklith stores</h2>
      <p>
        Account email, name, a one-way password hash, training preferences, usage counters, exercise
        history, transcripts, analysis reports, and subscription identifiers. We do not store card
        details; Stripe processes payment information. If email is configured, our email provider (Resend) delivers account emails such as password resets.
      </p>
      <h2>Recording and AI processing</h2>
      <p>
        You agree to this notice and the Terms once, when you create your account; if either changes
        materially, we ask you to review and accept again before you continue. Your browser asks for
        permission before Talklith can use your camera or microphone, and you can revoke it in your
        browser settings at any time. Recording and playback happen on your device; nothing is uploaded
        until you choose “Get my feedback” for a recording.
      </p>
      <p>
        Your audio is transcribed and measured on Talklith’s own server: speech recognition, voice
        activity and pitch are computed by open-source models running in our processing worker, and
        your audio is not sent to an AI provider. Only the transcript and the exercise context are sent
        to the configured AI provider (Google Gemini or OpenAI) for content feedback. Provider-side
        retention, safety monitoring and contractual terms are governed by that provider. Review{' '}
        <a href="https://ai.google.dev/gemini-api/terms" target="_blank" rel="noreferrer">
          the Gemini API terms
        </a>{' '}
        or{' '}
        <a href="https://developers.openai.com/api/docs/guides/your-data" target="_blank" rel="noreferrer">
          OpenAI’s data documentation
        </a>{' '}
        before submitting sensitive information.
      </p>
      <h2>Optional eye-contact estimate</h2>
      <p>
        When you choose to measure eye contact, MediaPipe Face Landmarker runs locally in your
        browser. It compares your eye and head position with a short calibration taken while you look
        at the camera, and produces only a summary: the share of time and the time ranges in which you
        looked away or down. No face measurements, face geometry or images are sent for this purpose
        or stored, and the estimate is never used to identify you. The summary and the recording are
        uploaded only when you submit your session. These observations do not infer emotion, honesty,
        personality, confidence, intelligence, or employability.
      </p>
      <h2>Retention and deletion</h2>
      <p>
        Uploaded recordings expire within 24 hours by default. Access ends at expiry; a continuously
        running worker deletes stored media. Transcripts and feedback persist until you delete a
        session or your account. Deleting a completed session removes its recording and report;
        consumed usage counters remain until account deletion. Account deletion cancels active
        subscriptions and removes your account, recordings, reports, and preferences. Payment
        processors may retain transaction records under their own policies.
      </p>
      <h2>Access and hosting</h2>
      <p>
        Session data requires an authenticated owner. Recordings are stored outside public assets or
        in a private object-storage bucket. Playback links are authorized and temporary.
        Infrastructure operators and configured service providers process data as necessary to
        operate the application. Local deployment operators control storage and backups.
      </p>
      <h2>Before a public launch</h2>
      <p>
        This MVP does not claim legal or regulatory compliance. The operating business must publish
        its contact details, jurisdiction-specific policies, backup retention rules, vendor
        agreements, and any applicable rights-request process before accepting public customers.
      </p>
      <Link className="button secondary small" href="/">
        Back to Talklith
      </Link>
    </main>
  );
}
