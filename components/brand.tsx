import Link from 'next/link';
export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/" className="brand" aria-label="Talklith home">
      <svg width="29" height="31" viewBox="0 0 29 31" fill="none" aria-hidden="true">
        <path d="M1 9h6v21H1zM11 1h6v29h-6zM21 12h6v18h-6z" fill="currentColor" />
      </svg>
      {!compact && (
        <span>
          talklith<span className="brand-dot">.</span>
        </span>
      )}
    </Link>
  );
}
