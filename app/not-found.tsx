import Link from "next/link";

export default function MissingRoutePage() {
  return (
    <main className="not-found-page">
      <section className="not-found-panel" aria-labelledby="not-found-title">
        <span className="not-found-code">404</span>
        <h1 id="not-found-title">Page not found</h1>
        <p>The dashboard page you opened does not exist or has moved.</p>
        <Link className="not-found-link" href="/">
          Back to dashboard
        </Link>
      </section>
    </main>
  );
}
