import Link from 'next/link';
export default function NotFound() {
  return (
    <main id="main" className="not-found">
      <span className="eyebrow">404 · A MOMENT OFF SCRIPT</span>
      <h1>This page isn’t here.</h1>
      <p>Let’s get back to your next good conversation.</p>
      <Link href="/dashboard" className="button primary">
        Back to your practice
      </Link>
    </main>
  );
}
