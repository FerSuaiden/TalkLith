import Link from 'next/link';
import {
  ArrowUpRight,
  AudioLines,
  BriefcaseBusiness,
  ChartNoAxesCombined,
  Lightbulb,
  MessageSquare,
  Presentation,
  Users,
  Video,
} from 'lucide-react';
export const categoryIcons: Record<string, typeof Video> = {
  'Job Interviews': BriefcaseBusiness,
  'Public Speaking': AudioLines,
  Presentations: Presentation,
  'Leadership Communication': Users,
  'Sales Pitches': ChartNoAxesCombined,
  'Explaining Complex Topics': Lightbulb,
  'Everyday Communication': MessageSquare,
};
export function Eyebrow({ children }: { children: React.ReactNode }) {
  return <div className="eyebrow">{children}</div>;
}
export function PageHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {action}
    </div>
  );
}
export function EmptyState({
  title,
  description,
  href,
  label,
  icon: Icon = AudioLines,
}: {
  title: string;
  description: string;
  href?: string;
  label?: string;
  icon?: typeof Video;
}) {
  return (
    <div className="empty-state">
      <div className="empty-icon">
        <Icon size={25} strokeWidth={1.4} />
      </div>
      <h3>{title}</h3>
      <p>{description}</p>
      {href && (
        <Link className="button secondary small" href={href}>
          {label}
          <ArrowUpRight size={15} />
        </Link>
      )}
    </div>
  );
}
export function formatDuration(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, '0')}`;
}

/** Renders a framework like "Situation → Task → Action → Result" as chips (no reliance on the arrow glyph). */
export function Steps({ text }: { text: string }) {
  const parts = text.split(/\s*→\s*/);
  return (
    <span className="steps">
      {parts.map((p, i) => (
        <span key={p + i} className="step-chip">
          {p}
        </span>
      ))}
    </span>
  );
}

/** The Progress area has two views; both live under the "Progress" nav item. */
export function ProgressTabs({ active }: { active: 'sessions' | 'trends' }) {
  const tabs = [
    { id: 'sessions', href: '/history', label: 'Sessions' },
    { id: 'trends', href: '/progress', label: 'Trends' },
  ] as const;
  return (
    <nav className="page-tabs" aria-label="Progress views">
      {tabs.map((t) => (
        <Link key={t.id} href={t.href} className={active === t.id ? 'active' : ''} aria-current={active === t.id ? 'page' : undefined}>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
