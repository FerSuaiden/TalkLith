'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ExpandableGrid } from './expandable-grid';
import {
  ArrowRight,
  BriefcaseBusiness,
  Check,
  LoaderCircle,
  LockKeyhole,
  MessageCircleQuestion,
  PenLine,
  Plus,
  Trash2,
} from 'lucide-react';

type Q = { id: string; prompt: string; source: string; context: string | null; practiced: boolean };
const SOURCE: Record<string, string> = {
  own: 'Your question',
  job_posting: 'Job posting',
  follow_up: 'Follow-up',
};

/** Practice page: questions for the user's own job (pasted posting, typed question, saved follow-ups). Pro. */
export function CustomQuestions({ pro, questions }: { pro: boolean; questions: Q[] }) {
  const router = useRouter();
  // The form stays closed until "Add a question"; it opens on the job posting, with a link to type a question instead.
  const [mode, setMode] = useState<'posting' | 'own' | null>(null);
  const [posting, setPosting] = useState('');
  const [own, setOwn] = useState('');
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  async function call(url: string, init: RequestInit, label: string) {
    setBusy(label);
    setMsg(null);
    try {
      const r = await fetch(url, { headers: { 'content-type': 'application/json' }, ...init });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error);
      router.refresh();
      return data;
    } catch (e) {
      setMsg({
        kind: 'error',
        text: e instanceof Error && e.message ? e.message : 'Please try again.',
      });
      return null;
    } finally {
      setBusy('');
    }
  }

  if (!pro)
    return (
      <Link className="your-q-teaser" href="/settings?upgrade=question#plan">
        <BriefcaseBusiness size={18} />
        <span>
          <strong>Questions for your job</strong> Paste a job posting and practice the questions
          that role is likely to bring up.
        </span>
        <span className="q-lock">
          <LockKeyhole size={12} /> Pro
        </span>
      </Link>
    );

  return (
    <section className="q-group">
      <div className="q-group-head">
        <h2>Questions for your job</h2>
        <p>
          {questions.length
            ? 'Your saved questions and follow-ups.'
            : 'Paste a job posting or type a question you expect.'}
        </p>
      </div>
      {!mode && (
        <button
          type="button"
          className="button secondary small your-q-add"
          onClick={() => setMode('posting')}
        >
          <Plus size={15} /> Add a question
        </button>
      )}
      {(mode || msg) && (
        <div className="your-q-form">
          {mode === 'posting' ? (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const data = await call(
                  '/api/questions/from-posting',
                  { method: 'POST', body: JSON.stringify({ posting }) },
                  'posting',
                );
                if (data) {
                  setPosting('');
                  setMode(null);
                  setMsg({
                    kind: 'ok',
                    text: `Added ${data.added} questions${data.role ? ' for ' + data.role : ''}. They’re below.`,
                  });
                }
              }}
            >
              <label>
                Job posting
                <textarea
                  value={posting}
                  onChange={(e) => setPosting(e.target.value)}
                  rows={6}
                  maxLength={15000}
                  placeholder="Paste the full posting: the role, responsibilities and requirements."
                />
              </label>
              <div className="your-q-row">
                <button className="button primary" disabled={!!busy || posting.trim().length < 200}>
                  {busy === 'posting' ? (
                    <>
                      <LoaderCircle className="spin" size={16} /> Reading the posting…
                    </>
                  ) : (
                    'Suggest questions'
                  )}
                </button>
                <button type="button" className="text-link" onClick={() => setMode(null)}>
                  Cancel
                </button>
              </div>
              <p className="form-note">
                The posting is sent to our AI provider to write the questions and is not stored.{' '}
                <button type="button" className="text-link inline" onClick={() => setMode('own')}>
                  <PenLine size={13} /> Or type your own question
                </button>
              </p>
            </form>
          ) : mode === 'own' ? (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (
                  await call(
                    '/api/questions',
                    { method: 'POST', body: JSON.stringify({ prompt: own }) },
                    'own',
                  )
                ) {
                  setOwn('');
                  setMode(null);
                }
              }}
            >
              <label>
                Your question
                <input
                  value={own}
                  onChange={(e) => setOwn(e.target.value)}
                  maxLength={300}
                  placeholder="Tell me about a time you had to learn something quickly."
                />
              </label>
              <div className="your-q-row">
                <button className="button primary" disabled={!!busy || own.trim().length < 10}>
                  {busy === 'own' ? 'Adding…' : 'Add question'}
                </button>
                <button type="button" className="text-link" onClick={() => setMode(null)}>
                  Cancel
                </button>
              </div>
              <p className="form-note">
                <button
                  type="button"
                  className="text-link inline"
                  onClick={() => setMode('posting')}
                >
                  <BriefcaseBusiness size={13} /> Or paste a job posting instead
                </button>
              </p>
            </form>
          ) : null}
          {msg && <p className={msg.kind === 'ok' ? 'saved-note' : 'error-message'}>{msg.text}</p>}
        </div>
      )}
      {questions.length > 0 && (
        <ExpandableGrid
          label="saved questions"
          items={questions.map((q) => (
            <div className="q-card your-q" key={q.id}>
              <span className="q-top">
                <span className="q-cat">
                  {q.source === 'follow_up' ? <MessageCircleQuestion size={13} /> : null}
                  {SOURCE[q.source] ?? 'Your question'}
                  {q.context && q.source === 'job_posting' ? ' · ' + q.context : ''}
                </span>
                {q.practiced && (
                  <span className="q-done">
                    <Check size={13} /> Practiced
                  </span>
                )}
              </span>
              <Link className="your-q-link" href={'/practice/q/' + q.id}>
                <span className="q-prompt full">{q.prompt}</span>
              </Link>
              <span className="q-foot">
                <Link href={'/practice/q/' + q.id} className="your-q-go">
                  Practice <ArrowRight size={15} />
                </Link>
                <button
                  type="button"
                  className="icon-button"
                  aria-label="Delete question"
                  title="Delete question"
                  disabled={!!busy}
                  onClick={() => call('/api/questions/' + q.id, { method: 'DELETE' }, 'delete')}
                >
                  <Trash2 size={15} />
                </button>
              </span>
            </div>
          ))}
        />
      )}
    </section>
  );
}
