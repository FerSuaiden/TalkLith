'use client';
import { useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Check, ChevronDown, Menu, X } from 'lucide-react';
import { Brand } from './brand';
export function MarketingNav() {
  const [open, setOpen] = useState(false);
  return (
    <header className="marketing-header">
      <div className="container marketing-nav">
        <Brand />
        <nav
          className={open ? 'marketing-links open' : 'marketing-links'}
          aria-label="Main navigation"
        >
          <Link href="/#how-it-works" onClick={() => setOpen(false)}>
            How it works
          </Link>
          <Link href="/#practice" onClick={() => setOpen(false)}>
            What you can practice
          </Link>
          <Link href="/#pricing" onClick={() => setOpen(false)}>
            Pricing
          </Link>
        </nav>
        <div className="nav-actions">
          <Link href="/login" className="login-link">
            Log in
          </Link>
          <Link href="/signup" className="button secondary small">
            Get started <ArrowUpRight size={15} />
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
const faqs = [
  [
    'What does Talklith actually analyze?',
    'Talklith listens to every word you say, filler words included, and measures pace, pauses and how much your voice varies compared with your own recordings. A checklist built for interviews reviews what you said, quoting your exact words. Optional eye contact runs on your device. You get one focus for your next attempt and the exact moments to replay.',
  ],
  [
    'Can I practice without a camera?',
    'Yes. Audio-only practice includes the verbatim transcript, voice measurements, and content feedback. Eye contact is only measured when you practice with a camera.',
  ],
  [
    'How does the free plan work?',
    'You receive two complimentary AI analyses and access to selected exercises. There is no card required. Recording and reviewing a response on your device does not use an analysis.',
  ],
  [
    'Will Talklith judge my accent or personality?',
    'No. Feedback focuses on how your response addresses the prompt. Talklith does not use accent, facial expression, posture, or movement to infer honesty, intelligence, personality, emotion, or employability.',
  ],
  [
    'What happens to my recordings?',
    'Uploaded recordings are private and expire within 24 hours under the default retention policy. You can delete completed sessions and their transcripts and feedback at any time. Your audio is analyzed on our own server; only the transcript is sent to our AI provider, and nothing is uploaded until you ask for feedback on a recording.',
  ],
  [
    'Can I cancel Pro at any time?',
    'Yes. Use the billing portal in Settings to cancel before your next renewal. Pro renews at $19.99 USD per month. Your access continues through your paid period when you cancel at period end.',
  ],
];
export function FAQ() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <div className="faq-list">
      {faqs.map(([q, a], i) => (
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
