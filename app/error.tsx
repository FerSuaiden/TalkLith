'use client';
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main id="main" className="not-found">
      <span className="eyebrow">LET’S TRY THAT AGAIN</span>
      <h1>We couldn’t load this page.</h1>
      <p>
        Please check your connection and try again. If you’re setting up locally, make sure the
        database is running and migrations have been applied.
      </p>
      <button className="button primary" onClick={reset}>
        Try again
      </button>
    </main>
  );
}
