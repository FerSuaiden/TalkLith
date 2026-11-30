import Link from 'next/link';
import {
  ArrowRight,
  AudioLines,
  Ban,
  Check,
  ClipboardCheck,
  Eye,
  FileText,
  Mic,
  PenLine,
  ShieldCheck,
  Shuffle,
  Target,
  TrendingUp,
} from 'lucide-react';
import { MarketingNav, FAQ, PlanFeatures } from '@/components/marketing';
import { ProductDemo } from '@/components/demo';
import { PageBeacon } from '@/components/page-beacon';
import { Brand } from '@/components/brand';
import { exercises } from '@/lib/exercises';
import { briefings } from '@/lib/briefings';
import { freeOffer, proLimit } from '@/lib/config';
export const dynamic = 'force-dynamic';

const FEATURES = [
  {
    icon: Target,
    title: 'One clear thing to fix',
    text: 'No wall of scores. You get the single change that will help most on your next try, with a 30-second drill.',
  },
  {
    icon: PenLine,
    title: 'Your answer, rewritten',
    text: 'A stronger version built from what you actually said. Add missing facts and it rewrites with them. It never invents achievements.',
  },
  {
    icon: AudioLines,
    title: 'Moments to replay',
    text: 'Jump to the exact second you said “um” three times, paused mid-sentence or looked away from the camera.',
  },
  {
    icon: ClipboardCheck,
    title: 'An interview checklist',
    text: 'Did you answer the question, give a real example and state the result? Every check quotes your own words.',
  },
  {
    icon: FileText,
    title: 'Every word, verbatim',
    text: 'Your transcript keeps every “um” and “uh”, so filler counts are real, not guessed.',
  },
  {
    icon: TrendingUp,
    title: 'See what improved',
    text: 'Answer the same question again and the report compares it with your last attempt.',
  },
];

export default function Home() {
  const interview = exercises.filter((e) => e.category === 'Job Interviews');
  const others = exercises.filter((e) => e.category !== 'Job Interviews' && e.id !== 'read-and-explain');
  const offer = freeOffer();
  const practice = exercises.filter((e) => e.id !== 'read-and-explain');
  const freeCount = practice.filter((e) => e.free).length;
  const freeInterview = interview.filter((e) => e.free).length;
  return (
    <>
      <MarketingNav />
      <PageBeacon name="landing_view" />
      <main id="main">
        <section className="lp-hero container">
          <span className="lp-kicker">
            <Mic size={14} /> Interview practice with AI feedback
          </span>
          <h1>
            Practice your interview answers out loud.
            <span> Know exactly what to fix.</span>
          </h1>
          <p className="lp-sub">
            Answer common interview questions on camera or with audio only. In about a minute you see the one thing to change, the
            moments to replay and a stronger version of your own answer.
          </p>
          <div className="lp-actions">
            <Link href="/signup" className="button primary">
              Start free <ArrowRight size={18} />
            </Link>
            <a href="#example" className="button secondary">
              See an example report
            </a>
          </div>
          <p className="lp-note">
            <Check size={15} /> Free: {offer.short}, with the full report <span aria-hidden="true">·</span> No credit card
          </p>
        </section>

        <section className="container lp-demo" id="example">
          <ProductDemo />
        </section>

        <section className="container lp-section" id="how-it-works">
          <h2 className="lp-h2">How it works</h2>
          <ol className="lp-steps">
            <li>
              <span>1</span>
              <h3>Pick a question</h3>
              <p>Start with “Tell me about yourself”. Each question comes with a simple structure and an example answer.</p>
            </li>
            <li>
              <span>2</span>
              <h3>Answer out loud</h3>
              <p>Take 30 seconds to think, then record one to two minutes. Camera or audio only, in your browser.</p>
            </li>
            <li>
              <span>3</span>
              <h3>Fix one thing, try again</h3>
              <p>Read your feedback, work on the one focus and answer again. The next report shows whether it changed.</p>
            </li>
          </ol>
        </section>

        <section className="container lp-section">
          <h2 className="lp-h2">What you get after every answer</h2>
          <div className="lp-features">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <div className="lp-feature" key={title}>
                <Icon size={22} strokeWidth={1.6} />
                <h3>{title}</h3>
                <p>{text}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="container lp-section lp-questions" id="practice">
          <div>
            <h2 className="lp-h2">Start with the questions every interview asks</h2>
            <p>Then practice updates, pitches and everyday requests at work.</p>
          </div>
          <div className="lp-q-list">
            {interview.map((e) => (
              <div className="lp-q" key={e.id}>
                <strong>{e.title}</strong>
                <span>“{e.prompt}”</span>
              </div>
            ))}
            <div className="lp-q-more">
              Plus {others.length} more: {others.map((e) => e.title).join(', ')}.
            </div>
          </div>
        </section>

        <section className="container lp-section">
          <div className="lp-explain">
            <Shuffle size={26} strokeWidth={1.6} />
            <div>
              <h2>Read &amp; explain: get better at explaining things</h2>
              <p>
                Spin a real topic, read a short Wikipedia article for five minutes, then explain it from memory to a friend, a
                child or your manager. Your feedback checks what you got right and wrong against the article itself.
              </p>
            </div>
            <Link href="/signup" className="button secondary">
              Try it free
            </Link>
          </div>
        </section>

        <section className="container lp-trust">
          <div>
            <ShieldCheck size={20} />
            <span>
              <strong>Recordings deleted within 24 hours.</strong> Transcripts stay until you delete them.
            </span>
          </div>
          <div>
            <Eye size={20} />
            <span>
              <strong>Eye contact is measured on your device.</strong> No face data is stored.
            </span>
          </div>
          <div>
            <Ban size={20} />
            <span>
              <strong>No accent, emotion or personality scoring.</strong> Only what you said and how you said it.
            </span>
          </div>
        </section>

        <section id="pricing" className="container lp-section">
          <h2 className="lp-h2 center">Simple pricing</h2>
          <div className="pricing-grid">
            <div className="pricing-card">
              <h3>Free</h3>
              <div className="price">
                $0<span>no card needed</span>
              </div>
              <p>See the whole practice loop on your own answer.</p>
              <Link href="/signup" className="button secondary full">
                Start free
              </Link>
              <PlanFeatures
                items={[
                  `${offer.line}`,
                  `Pick from ${freeCount} exercises, including ${freeInterview} interview questions, or a Read & explain topic`,
                  'See what changed on your second try',
                  'Camera or audio-only recording',
                ]}
              />
            </div>
            <div className="pricing-card featured">
              <h3>Pro</h3>
              <div className="price">
                $19.99<span>/ month</span>
              </div>
              <p>For a job search or a big presentation coming up.</p>
              <Link href="/signup?plan=pro" className="button primary full">
                Get Pro
              </Link>
              <PlanFeatures
                items={[
                  `${proLimit()} analyses every month`,
                  `Every question: all ${practice.length} exercises and ${briefings.length} Read & explain topics`,
                  'Progress trends across your attempts',
                  'Compare each retry with the last one',
                  'Cancel anytime in a couple of clicks',
                ]}
              />
              <div className="renewal-note">$19.99 USD, billed monthly. Renews until canceled.</div>
            </div>
          </div>
        </section>

        <section className="container lp-section lp-faq" id="faq">
          <h2 className="lp-h2">Questions</h2>
          <FAQ free={offer.short} />
        </section>

        <section className="container lp-final">
          <h2>Practice your first answer in three minutes.</h2>
          <Link href="/signup" className="button primary">
            Start free <ArrowRight size={18} />
          </Link>
        </section>
      </main>
      <footer className="footer container">
        <div>
          <Brand />
        </div>
        <div>
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
          <span>© {new Date().getFullYear()} Talklith</span>
        </div>
      </footer>
    </>
  );
}
