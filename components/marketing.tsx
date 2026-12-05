'use client';
import { useState } from 'react';
import Link from 'next/link';
import { Check, ChevronDown, Menu, X } from 'lucide-react';
import { Brand } from './brand';
export function MarketingNav() {
  const [open, setOpen] = useState(false);
  return (
    <header className="marketing-header">
      <div className="container marketing-nav">
        <Brand />
        <nav className={open ? 'marketing-links open' : 'marketing-links'} aria-label="Main navigation">
          <Link href="/#how-it-works" onClick={() => setOpen(false)}>
            How it works
          </Link>
          <Link href="/#example" onClick={() => setOpen(false)}>
            Example report
          </Link>
          <Link href="/#pricing" onClick={() => setOpen(false)}>
            Pricing
          </Link>
          <Link href="/#faq" onClick={() => setOpen(false)}>
            FAQ
          </Link>
        </nav>
        <div className="nav-actions">
          <Link href="/login" className="login-link">
            Log in
          </Link>
          <Link href="/signup" className="button primary small">
            Start free
          </Link>
          <button
            className="icon-button mobile-menu"
            aria-label={open ? 'Close menu' : 'Open menu'}
            onClick={() => setOpen(!open)}
          >
            {open ? <X size={21} /> : <Menu size={21} />}
          </button>
        </div>
      </div>
    </header>
  );
}
const faqs = (free: string) => [
  [
    'What does Talklith actually analyze?',
    'It transcribes every word you say, fillers included, and measures pace, pauses and how much your voice varies compared with your own recordings. An interview checklist reviews what you said and quotes your exact words. Eye contact is optional and runs on your device. You get one focus for your next attempt and the exact moments to replay.',
  ],
  [
    'How does the free plan work?',
    `Free is ${free}, with the full report both times: pick any free interview question or a Read & explain topic, get your feedback, then answer again and see what changed. No card is needed. Recording and playing back an answer on your device does not use an analysis.`,
  ],
  [
    'Can I practice without a camera?',
    'Yes. Audio-only practice includes the verbatim transcript, voice measurements and content feedback. Eye contact is only measured when you use a camera.',
  ],
  [
    'Will Talklith judge my accent or personality?',
    'No. Feedback is about what you said and how you delivered it. Talklith does not use your accent, facial expression, posture or movement to judge honesty, intelligence, personality, emotion or employability.',
  ],
  [
    'What happens to my recordings?',
    'Nothing is uploaded until you ask for feedback. Uploaded recordings are private and deleted within 24 hours. Your audio is analyzed on our own server and only the transcript is sent to our AI provider. You can delete any session, with its transcript and feedback, at any time.',
  ],
  [
    'Can I cancel Pro at any time?',
    'Yes. Cancel from Settings in a couple of clicks. Pro costs $19.99 USD per month and you keep it until the end of the month you paid for.',
  ],
];
export function FAQ({ free = 'one question, answered twice' }: { free?: string }) {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <div className="faq-list">
      {faqs(free).map(([q, a], i) => (
        <div className={'faq-item ' + (open === i ? 'expanded' : '')} key={q}>
          <button
            aria-expanded={open === i}
            aria-controls={'faq-' + i}
            onClick={() => setOpen(open === i ? null : i)}
          >
            {q}
            <ChevronDown size={18} />
          </button>
          <div id={'faq-' + i} hidden={open !== i}>
            <p>{a}</p>
          </div>
        </div>
      ))}
    </div>
  );
}
export function PlanFeatures({ items }: { items: string[] }) {
  return (
    <ul className="plan-features">
      {items.map((item) => (
        <li key={item}>
          <Check size={15} />
          {item}
        </li>
      ))}
    </ul>
  );
}
