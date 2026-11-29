import { Brand } from './brand';
import { AuthForm } from './auth-form';
import { ArrowLeft, Check } from 'lucide-react';
import Link from 'next/link';
export function AuthPage({ register = false, notice }: { register?: boolean; notice?: string }) {
  return (
    <AuthShell
      eyebrow={register ? 'YOUR NEXT CHAPTER' : 'BACK TO YOUR PRACTICE'}
      title={register ? 'Make room for your voice.' : 'Good to see you again.'}
      subtitle={register ? 'Two complimentary analyses. A clearer next step.' : 'Pick up where you left off.'}
      perks={register}
    >
      {notice && <div className="notice success">{notice}</div>}
      <AuthForm register={register} />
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
  eyebrow: string;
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
          <span className="eyebrow">A PLACE TO FIND YOUR VOICE</span>
          <h1>
            Good communication
            <br />
            starts with
            <br />
            <span>practice.</span>
          </h1>
          <p>
            Your next interview. Your next presentation.
            <br />
            Your next step forward.
          </p>
          <div className="auth-aside-lines" aria-hidden="true">
            {[42, 66, 110, 158, 210, 260, 210, 158, 110, 66, 42].map((h, i) => (
              <i key={i} style={{ height: h }} />
            ))}
          </div>
        </div>
        <span className="label">SPEAK WITH IMPACT.</span>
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
          <span className="eyebrow">{eyebrow}</span>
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
        <div className="auth-panel-footer">A little practice. A lasting presence.</div>
      </section>
    </main>
  );
}
