'use client';
import { useState } from 'react';
import { ArrowRight, Check, ChevronRight, Play, Sparkles, Target, AudioLines } from 'lucide-react';
const heights = [
  8, 13, 20, 12, 27, 36, 21, 13, 31, 48, 34, 19, 29, 16, 43, 55, 38, 25, 46, 31, 18, 11, 26, 39, 52,
  34, 23, 45, 31, 16, 9, 21, 35, 48, 27, 19, 33, 41, 22, 13, 28, 45, 32, 18, 9, 16, 28, 39, 22, 12,
  7, 18, 30, 21, 11, 6,
];
export function ProductDemo() {
  const [tab, setTab] = useState('Overview');
  return (
    <div className="demo-window">
      <div className="demo-topbar">
        <div className="window-dots">
          <i />
          <i />
          <i />
        </div>
        <span>YOUR PRACTICE, WITH PERSPECTIVE</span>
        <span className="demo-live">
          <i />
          Illustrative example
        </span>
      </div>
      <div className="demo-content">
        <div className="demo-sidebar">
          <div className="demo-mini-brand">
            tl<span>.</span>
          </div>
          <div className="demo-side-icon selected">
            <AudioLines size={18} />
          </div>
          <div className="demo-side-icon">
            <Target size={18} />
          </div>
          <div className="demo-side-icon">
            <Sparkles size={18} />
          </div>
        </div>
        <div className="demo-main">
          <div className="demo-breadcrumb">
            Job interviews
            <ChevronRight size={12} />
            Your feedback
          </div>
          <div className="demo-title">
            <div>
              <span className="label">PRACTICE SESSION</span>
              <h3>A story worth telling.</h3>
            </div>
            <div className="complete-tag">
              <Check size={12} /> Analysis complete
            </div>
          </div>
          <div className="demo-tabs">
            {['Overview', 'Transcript', 'Next steps'].map((t) => (
              <button className={tab === t ? 'active' : ''} key={t} onClick={() => setTab(t)}>
                {t}
              </button>
            ))}
          </div>
          {tab === 'Overview' ? (
            <>
              <div className="demo-metrics">
                <div>
                  <span>Speaking pace</span>
                  <strong>
                    142 <small>wpm</small>
                  </strong>
                  <em>Transcript-based estimate</em>
                </div>
                <div>
                  <span>Response structure</span>
                  <strong>
                    4 <small>/ 5</small>
                  </strong>
                  <em>Coaching rubric</em>
                </div>
                <div>
                  <span>Your next focus</span>
                  <strong className="metric-text">Be specific.</strong>
                  <em>Give your impact a little context</em>
                </div>
              </div>
              <div className="wave-card">
                <div className="wave-label">
                  <span>
                    <Play size={12} fill="currentColor" /> Your response
                  </span>
                  <span>01:24</span>
                </div>
                <div className="waveform" aria-hidden="true">
                  {heights.map((h, i) => (
                    <i style={{ height: h + 'px', opacity: i > 37 ? 0.3 : 1 }} key={i} />
                  ))}
                </div>
                <div className="wave-times">
                  <span>00:00</span>
                  <span>00:30</span>
                  <span>01:00</span>
                  <span>01:24</span>
                </div>
              </div>
              <div className="demo-coach">
                <div className="coach-icon">
                  <Sparkles size={17} />
                </div>
                <div>
                  <span>ONE THING TO TRY</span>
                  <h4>Make your contribution concrete.</h4>
                  <p>
                    You said, “I helped improve the process.” Try explaining what you changed and
                    what happened next.
                  </p>
                </div>
                <ArrowRight size={18} />
              </div>
            </>
          ) : tab === 'Transcript' ? (
            <div className="demo-transcript">
              <span className="label">EXAMPLE TRANSCRIPT EXCERPT</span>
              <p>
                “I’m a project manager who enjoys making complicated work easier to follow. In my
                last role, <mark>I helped improve the process.</mark> I’m now looking for an
                opportunity to bring that experience to a growing team.”
              </p>
              <p className="muted">
                A useful response becomes stronger when the listener can picture your contribution.
              </p>
            </div>
          ) : (
            <div className="demo-transcript">
              <span className="label">A FOCUSED RETRY</span>
              <h3>Add one real example.</h3>
              <p>
                Choose a project. Write down your action and its outcome. Record the same response
                again, including those two details.
              </p>
              <div className="text-accent">Prepare → Practice → Reflect → Repeat</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
