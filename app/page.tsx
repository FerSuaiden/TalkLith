import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  AudioLines,
  Check,
  ChevronRight,
  Compass,
  Focus,
  Layers3,
  Play,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { MarketingNav, FAQ, PlanFeatures } from '@/components/marketing';
import { ProductDemo } from '@/components/demo';
import { Brand } from '@/components/brand';
import { Eyebrow, categoryIcons } from '@/components/ui';
import { categories } from '@/lib/exercises';
import { proLimit } from '@/lib/config';
export const dynamic = 'force-dynamic';
export default function Home() {
  return (
    <>
      <MarketingNav />
      <main id="main">
        <section className="hero container">
          <div className="hero-kicker">
            <span className="tiny-mark" /> A little practice. A lasting presence.
          </div>
          <h1>
            Speak with
            <br />
            <span>impact.</span>
          </h1>
          <p className="hero-subtitle">
            Practice interviews, presentations, and everyday communication with personalized AI
            feedback.
          </p>
          <div className="hero-actions">
            <Link href="/signup" className="button primary">
              Start practicing for free <ArrowUpRight size={18} />
            </Link>
            <a href="#how-it-works" className="button ghost">
              <span className="play-circle">
                <Play size={11} fill="currentColor" />
              </span>
              See how it works
            </a>
          </div>
          <div className="hero-note">
            <Check size={13} />
            Two complimentary analyses
            <span />
            No credit card required
          </div>
          <div className="hero-annotation">
            <span>CLARITY IS A SKILL.</span>
            <span>MAKE IT YOURS.</span>
          </div>
          <div className="hero-lines" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
            <i />
          </div>
        </section>
        <section className="container product-section" id="demo">
          <ProductDemo />
          <div className="demo-caption">
            <span>YOUR WORDS. YOUR PROGRESS. A CLEARER WAY FORWARD.</span>
            <span>
              Built around deliberate practice <Compass size={14} />
            </span>
          </div>
        </section>
        <section className="benefit-section container">
          <div className="section-intro">
            <Eyebrow>THE WAY YOU SHOW UP MATTERS</Eyebrow>
            <h2>
              You have something to say.
              <br />
              <span>Make it land.</span>
            </h2>
            <p>
              For the moments you can’t leave to chance—and the everyday conversations that move you
              forward.
            </p>
          </div>
          <div className="benefit-grid">
            {[
              {
                icon: Focus,
                title: 'Find your clarity.',
                text: 'Turn a complicated thought into a clear, focused message. Learn what to keep and what to leave out.',
              },
              {
                icon: AudioLines,
                title: 'Understand your delivery.',
                text: 'See your speaking pace, transcript, and measurable patterns. Get context for what the numbers mean.',
              },
              {
                icon: Layers3,
                title: 'Build through practice.',
                text: 'Take one useful insight into your next attempt. Compare the same exercise and see what changes.',
              },
            ].map(({ icon: Icon, title, text }, i) => (
              <div className="benefit" key={title}>
                <div className="benefit-top">
                  <Icon size={24} strokeWidth={1.3} />
                  <span>0{i + 1}</span>
                </div>
                <h3>{title}</h3>
                <p>{text}</p>
              </div>
            ))}
          </div>
        </section>
        <section className="how-section" id="how-it-works">
          <div className="container">
            <div className="section-row">
              <div>
                <Eyebrow>A SMALL HABIT. A STRONGER VOICE.</Eyebrow>
                <h2>Progress has a process.</h2>
              </div>
              <p>
                One prompt. A few minutes.
                <br />
                Something to build on.
              </p>
            </div>
            <div className="steps-grid">
              {[
                {
                  number: '01',
                  title: 'Set your intention.',
                  description:
                    'Choose a real-world exercise. Learn a simple framework and take a moment to organize your thoughts.',
                  visual: (
                    <div className="step-prompt">
                      <span className="label">YOUR NEXT INTERVIEW</span>
                      <p>
                        “Tell me about a challenge
                        <br />
                        you helped your team solve.”
                      </p>
                      <span>
                        Situation <ChevronRight size={11} /> Action <ChevronRight size={11} />{' '}
                        Result
                      </span>
                    </div>
                  ),
                },
                {
                  number: '02',
                  title: 'Give it a voice.',
                  description:
                    'Record a short response with your camera or microphone. This is your space to try, rethink, and try again.',
                  visual: (
                    <div className="step-record">
                      <div className="record-dot" />
                      <span>YOUR PRACTICE SPACE</span>
                      <div className="mini-wave" aria-hidden="true">
                        {[9, 20, 14, 30, 43, 25, 16, 34, 23, 38, 19, 12, 26, 16, 8].map((h, i) => (
                          <i key={i} style={{ height: h }} />
                        ))}
                      </div>
                      <span className="mono">
                        01:24 <span>/ 02:00</span>
                      </span>
                    </div>
                  ),
                },
                {
                  number: '03',
                  title: 'Make the next one better.',
                  description:
                    'Get feedback grounded in your response. Pick one priority, practice it, and repeat the exercise.',
                  visual: (
                    <div className="step-feedback">
                      <span className="label">
                        <Sparkles size={12} /> YOUR NEXT FOCUS
                      </span>
                      <h4>Lead with your main point.</h4>
                      <p>Give your listener a clear direction before you share the details.</p>
                      <span>
                        Try again <ArrowRight size={13} />
                      </span>
                    </div>
                  ),
                },
              ].map((step) => (
                <div className="step" key={step.number}>
                  <div className="step-visual">{step.visual}</div>
                  <span className="step-number">{step.number}</span>
                  <h3>{step.title}</h3>
                  <p>{step.description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
        <section className="container categories-section" id="practice">
          <div className="section-row">
            <div>
              <Eyebrow>REAL LIFE. REHEARSED.</Eyebrow>
              <h2>
                For your next big moment.
                <br />
                <span>And all the ones between.</span>
              </h2>
            </div>
            <Link href="/practice" className="text-link">
              Explore the exercises <ArrowUpRight size={16} />
            </Link>
          </div>
          <div className="category-grid">
            {categories.slice(1).map((category, i) => {
              const Icon = categoryIcons[category];
              return (
                <Link
                  href={'/practice?category=' + encodeURIComponent(category)}
                  className={'category-card category-' + i}
                  key={category}
                >
                  <Icon size={24} strokeWidth={1.3} />
                  <div>
                    <h3>{category}</h3>
                    <span>
                      {
                        [
                          'Tell a story that connects.',
                          'Give your ideas a presence.',
                          'Make every slide matter.',
                          'Lead with a clear direction.',
                          'Turn value into a conversation.',
                          'Make understanding easier.',
                          'Make the everyday count.',
                        ][i]
                      }
                    </span>
                  </div>
                  <ArrowUpRight size={17} />
                </Link>
              );
            })}
          </div>
        </section>
        <section className="feedback-section container">
          <div className="feedback-copy">
            <Eyebrow>FEEDBACK WITH A PURPOSE</Eyebrow>
            <h2>
              Less guesswork.
              <br />
              <span>A better next step.</span>
            </h2>
            <p>
              You don’t need a score for everything. You need to understand what worked, where your
              message could be clearer, and exactly what to practice next.
            </p>
            <ul>
              <li>
                <Check size={16} />
                Observations grounded in your response
              </li>
              <li>
                <Check size={16} />
                Three priorities, with practical exercises
              </li>
              <li>
                <Check size={16} />
                Measurable progress across attempts
              </li>
            </ul>
            <Link href="/signup" className="text-link">
              Meet your next practice session <ArrowRight size={16} />
            </Link>
          </div>
          <div className="feedback-example">
            <div className="example-top">
              <span>
                <Sparkles size={15} /> A MORE USEFUL KIND OF FEEDBACK
              </span>
              <span className="tag">Example</span>
            </div>
            <span className="label">WHAT WE OBSERVED</span>
            <blockquote>“I helped improve the process.”</blockquote>
            <p>Your role is clear, but your contribution is hard to picture.</p>
            <div className="feedback-divider" />
            <span className="label">WHY IT MATTERS</span>
            <p>A specific action helps an interviewer understand how you approach problems.</p>
            <div className="practice-prescription">
              <span>
                <Compass size={15} /> YOUR NEXT PRACTICE
              </span>
              <p>
                Choose one change you made. Explain the action, then the result—in two sentences.
              </p>
            </div>
            <div className="feedback-foot">
              <ShieldCheck size={13} />
              Coaching advice, grounded in transcript evidence.
            </div>
          </div>
        </section>
        <section id="pricing" className="pricing-section">
          <div className="container">
            <div className="center-intro">
              <Eyebrow>INVEST IN HOW YOU COMMUNICATE</Eyebrow>
              <h2>
                A little room to practice.
                <br />
                <span>A lot of room to grow.</span>
              </h2>
              <p>Start with two analyses. Build a habit when you’re ready.</p>
            </div>
            <div className="pricing-grid">
              <div className="pricing-card">
                <div className="plan-label">THE FIRST STEP</div>
                <h3>Free</h3>
                <div className="price">
                  $0<span>to get started</span>
                </div>
                <p>Discover what a focused practice session can do.</p>
                <Link href="/signup" className="button secondary full">
                  Start practicing <ArrowUpRight size={16} />
                </Link>
                <PlanFeatures
                  items={[
                    '2 complimentary AI analyses',
                    'Selected practice exercises',
                    'Transcript and basic feedback',
                    'Camera or audio-only recording',
                  ]}
                />
              </div>
              <div className="pricing-card featured">
                <div className="plan-label">
                  MAKE IT A HABIT <span>PRO</span>
                </div>
                <h3>Pro</h3>
                <div className="price">
                  $19.99<span>/ month</span>
                </div>
                <p>A deliberate practice routine for the way forward.</p>
                <Link href="/signup?plan=pro" className="button primary full">
                  Get started with Pro <ArrowUpRight size={16} />
                </Link>
                <PlanFeatures
                  items={[
                    `${proLimit()} AI analyses per billing month`,
                    'Every exercise and training program',
                    'Detailed, evidence-backed feedback',
                    'Session history and progress trends',
                    'Compare attempts of the same exercise',
                  ]}
                />
                <div className="renewal-note">
                  $19.99 USD, billed monthly. Renews until canceled.
                  <br />
                  Cancel anytime in your billing portal.
                </div>
              </div>
            </div>
          </div>
        </section>
        <section className="faq-section container">
          <div>
            <Eyebrow>A FEW THINGS TO KNOW</Eyebrow>
            <h2>
              Good questions.
              <br />
              <span>Clear answers.</span>
            </h2>
          </div>
          <FAQ />
        </section>
        <section className="final-cta container">
          <span className="tiny-mark" />
          <Eyebrow>YOUR NEXT CHAPTER STARTS WITH YOUR VOICE.</Eyebrow>
          <h2>
            Make yourself
            <br />
            <span>understood.</span>
          </h2>
          <Link href="/signup" className="button primary">
            Start practicing for free <ArrowUpRight size={18} />
          </Link>
          <p>No perfect words required. Just a place to begin.</p>
        </section>
      </main>
      <footer className="footer container">
        <div>
          <Brand />
          <p>Speak with impact.</p>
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
