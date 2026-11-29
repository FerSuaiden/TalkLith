import { Brand } from './brand';
import { AuthForm } from './auth-form';
import { ArrowLeft, Check } from 'lucide-react';
import Link from 'next/link';
import { freeLimit } from '@/lib/config';
export function AuthPage({ register = false, notice, next }: { register?: boolean; notice?: string; next?: string }) {
  return (
    <AuthShell
      title={register ? 'Create your free account' : 'Log in'}
      subtitle={register ? `${freeLimit()} analyses with the full report. No card needed.` : 'Pick up where you left off.'}
      perks={register}
    >
      {notice && <div className="notice success">{notice}</div>}
      <AuthForm register={register} next={next} />
    </AuthShell>
  );
}
export function AuthShell({
  eyebrow,
  title,
  subtitle,
  perks = false,
  children,
}: {
  eyebrow?: string;
  title: string;
  subtitle: string;
  perks?: boolean;
  children: React.ReactNode;
}) {
  return (
    <main id="main" className="auth-page">
      <aside className="auth-aside">
        <Brand />
        <div>
          <h1>
            Practice your interview answers <span>out loud.</span>
          </h1>
          <ul className="auth-aside-points">
            <li>
              <Check size={17} /> One clear thing to fix after every answer
            </li>
            <li>
              <Check size={17} /> The exact moments to replay
            </li>
            <li>
              <Check size={17} /> A stronger version of your own answer
            </li>
          </ul>
          <div className="auth-aside-lines" aria-hidden="true">
            {[42, 66, 110, 158, 210, 260, 210, 158, 110, 66, 42].map((h, i) => (
              <i key={i} style={{ height: h }} />
            ))}
          </div>
        </div>
        <span />
      </aside>
      <section className="auth-panel">
        <Link href="/" className="back-link">
          <ArrowLeft size={15} />
          Back to Talklith
        </Link>
        <div className="auth-box">
          <div className="auth-mobile-brand">
            <Brand />
          </div>
          {eyebrow && <span className="eyebrow">{eyebrow}</span>}
          <h2>{title}</h2>
          <p>{subtitle}</p>
          {perks && (
            <div className="auth-perks">
              <span>
                <Check size={12} />
                No card required
              </span>
              <span>
                <Check size={12} />
                Private by default
              </span>
            </div>
          )}
          {children}
        </div>
      </section>
    </main>
  );
}
