import Link from 'next/link';
import { Brand } from '@/components/brand';
export const metadata = { title: 'Product terms' };
export default function Terms() {
  return (
    <main className="legal-page container" id="main">
      <Brand />
      <span className="eyebrow">A CLEAR UNDERSTANDING</span>
      <h1>Product terms</h1>
      <p>MVP product notice · November 30, 2026</p>
      <h2>Practice and feedback</h2>
      <p>
        Talklith is a communication practice tool. AI feedback may be incomplete or incorrect.
        Scores are subjective coaching indicators, not diagnoses, certifications, hiring
        assessments, or guarantees of improvement. Review the supporting transcript evidence and use
        your own judgment.
      </p>
      <h2>Your recordings</h2>
      <p>
        Submit only recordings you have permission to process. Avoid confidential information and
        recordings of other people without their consent. You retain ownership of your content and
        allow processing needed to deliver the requested analysis.
      </p>
      <h2>Free and Pro</h2>
      <p>
        Free includes two analyses per account on one question of your choice from the free exercises or Read &amp; explain
        topics, so you can answer it, get feedback and answer it again. Analyses require a confirmed email address. Pro costs
        $19.99 USD per month and includes the monthly allowance shown at checkout and in Settings.
        Unused credits do not roll over. A failed or partial analysis returns its reserved credit;
        deleting a completed analysis does not restore it.
      </p>
      <p>
        Where payments are enabled, Pro renews monthly until canceled. Cancel through your billing
        portal before renewal. Period-end cancellation preserves paid access through the current
        billing period. Permanent account deletion immediately cancels an active subscription. Any
        refund policy must be established by the operating business before public launch.
      </p>
      <h2>Availability and limitations</h2>
      <p>
        Recording requires a supported browser, camera or microphone permission, and HTTPS or
        localhost. Analysis and billing depend on configured external services. Unavailable services
        do not generate simulated results or charge a payment.
      </p>
      <h2>Launch readiness</h2>
      <p>
        This notice describes the MVP’s behavior. The operating business must add its legal
        identity, contact details, applicable consumer terms, dispute process and
        jurisdiction-specific provisions before commercial launch.
      </p>
      <Link href="/" className="button secondary small">
        Back to Talklith
      </Link>
    </main>
  );
}
