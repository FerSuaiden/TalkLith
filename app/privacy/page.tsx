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
        details; Stripe processes payment information.
      </p>
      <h2>Recording and AI processing</h2>
      <p>
        Camera and microphone access begins only after you agree and enable your devices. Recording
        and playback happen on your device. Nothing is uploaded until you separately consent to
        private storage and external AI processing.
      </p>
      <p>
        Submitted audio is sent to OpenAI for transcription. Your transcript and exercise context
        are sent to OpenAI for content feedback. The application requests that content responses are
        not stored through the Responses API. This does not override provider retention, safety
        monitoring, or contractual terms. Review{' '}
        <a
          href="https://developers.openai.com/api/docs/guides/your-data"
          target="_blank"
          rel="noreferrer"
        >
          OpenAI’s data documentation
        </a>{' '}
        before submitting sensitive information.
      </p>
      <h2>Optional visual observations</h2>
      <p>
        MediaPipe runs locally in your browser. It computes limited summaries of landmark visibility
        and camera-relative movement. Summaries and the recording are uploaded only when you submit
        your session. These observations do not infer emotion, honesty, personality, confidence,
        intelligence, or employability.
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
