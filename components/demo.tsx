'use client';
import { useState } from 'react';
import { ArrowRight, AudioLines, Check, Clock3, Eye, Play, Target, X } from 'lucide-react';

/** Landing page: an illustrative report with the same parts as the real one (focus, comparison, rewrite, moments, checklist). */
const heights = [
  8, 13, 20, 12, 27, 36, 21, 13, 31, 48, 34, 19, 29, 16, 43, 55, 38, 25, 46, 31, 18, 11, 26, 39, 52, 34, 23, 45, 31, 16, 9, 21, 35,
  48, 27, 19, 33, 41, 22, 13, 28, 45, 32, 18, 9, 16, 28, 39, 22, 12, 7, 18, 30, 21, 11, 6,
];
const DURATION = 84;
const MOMENTS = [
  { t: 8, icon: AudioLines, title: '3 filler words in 5 seconds', detail: '“So, um, the, um, the project was…” Pause silently instead of filling the gap.' },
  { t: 31, icon: Eye, title: 'Looked down for 4 seconds', detail: 'Right as you described your role. Look back at the camera when you make your key point.' },
  { t: 52, icon: Clock3, title: '1.4 s pause in the middle of a sentence', detail: 'You stopped after “and then I”. Pauses land better between sentences.' },
];
const CHECKS = [
  { pass: true, label: 'Answers the question', quote: 'We had a release that kept slipping every sprint.' },
  { pass: false, label: 'Gives a specific example', quote: 'I helped improve the process.' },
  { pass: true, label: 'Takes personal ownership', quote: 'I decided to talk to both leads myself.' },
  { pass: false, label: 'States the result', quote: 'Things got better after that.' },
  { pass: true, label: 'Constructive tone', quote: 'Both teams were trying to do the right thing.' },
];
const TABS = ['Improved answer', 'Moments to replay', 'Checklist'] as const;
const clock = (t: number) => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;

export function ProductDemo() {
  const [tab, setTab] = useState<(typeof TABS)[number]>(TABS[0]);
  const [moment, setMoment] = useState(0);
  return (
    <div className="demo2" aria-label="Example report">
      <div className="demo2-bar">
        <span>Example report</span>
        <span className="demo2-q">“Tell me about a time you faced a difficult problem at work.”</span>
      </div>
      <div className="demo2-body">
        <div className="demo2-focus">
          <span className="next-label">
            <Target size={15} /> Your one thing to work on
          </span>
          <h3>Give one specific example</h3>
          <p>You described the problem in general terms, so the interviewer can’t picture what you did.</p>
          <div className="focus-drill">
            <strong>Try this:</strong> name the one thing you changed and what happened next, in two sentences.
          </div>
        </div>
        <div className="demo2-compare">
          <span>Compared with last time</span>
          <div>
            <strong>Filler words</strong> 5.1 <ArrowRight size={13} /> 2.3 per min <em>better</em>
          </div>
          <div>
            <strong>Content checks</strong> 2 <ArrowRight size={13} /> 3 of 5 <em>better</em>
          </div>
        </div>
        <div className="demo2-tabs" role="tablist" aria-label="Example report sections">
          {TABS.map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'active' : ''} onClick={() => setTab(t)}>
              {t}
            </button>
          ))}
        </div>
        <div className="demo2-panel" role="tabpanel">
          {tab === 'Improved answer' ? (
            <div className="demo2-rewrite">
              <div>
                <span className="rewrite-label muted-label">You said</span>
                <p>“We had a lot of issues with the release process, and I helped improve it, and um, things got better after that.”</p>
              </div>
              <div className="demo2-facts">
                <span>You added two facts:</span>
                <span>What did you change? “A 15-minute check-in between design and engineering.”</span>
                <span>What happened? “We shipped the next three releases on time.”</span>
              </div>
              <div className="demo2-improved">
                <span className="rewrite-label">Your answer, improved with your facts</span>
                <p>
                  “Our releases kept slipping because design and engineering found problems too late. I set up a 15-minute check-in
                  between the two teams before each sprint, and we shipped the next three releases on time.”
                </p>
              </div>
            </div>
          ) : tab === 'Moments to replay' ? (
            <div className="demo2-moments">
              <div className="demo2-wave" aria-hidden="true">
                {heights.map((h, i) => (
                  <i key={i} style={{ height: h }} />
                ))}
                {MOMENTS.map((m, i) => (
                  <b key={m.t} className={i === moment ? 'on' : ''} style={{ left: `${(m.t / DURATION) * 100}%` }} />
                ))}
              </div>
              <ol>
                {MOMENTS.map((m, i) => {
                  const Icon = m.icon;
                  return (
                    <li key={m.t}>
                      <button className={i === moment ? 'on' : ''} onClick={() => setMoment(i)}>
                        <span className="moment-time">{clock(m.t)}</span>
                        <Icon size={16} />
                        <span>
                          <strong>{m.title}</strong>
                          <span>{m.detail}</span>
                        </span>
                        <Play size={14} />
                      </button>
                    </li>
                  );
                })}
              </ol>
            </div>
          ) : (
            <ul className="demo2-checks">
              {CHECKS.map((c) => (
                <li key={c.label} className={c.pass ? 'pass' : 'fail'}>
                  {c.pass ? <Check size={16} /> : <X size={16} />}
                  <span>
                    <strong>{c.label}</strong>
                    <span>“{c.quote}”</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
