import { Link } from "react-router-dom";

// Dashboard entry point. Static wording only — it never shows a
// recommendation; the real ones live on /student/smart-study.
export function SmartStudyEntryCard() {
  return (
    <section
      className="glass-card flex h-full flex-col justify-between rounded-2xl p-4 transition-colors hover:border-copper/60"
      aria-labelledby="smart-study-card-title"
    >
      <div>
        <div className="flex items-center justify-between gap-2">
          <p id="smart-study-card-title" className="font-mono text-[11px] font-semibold uppercase tracking-widest text-copper-dark">
            <span aria-hidden="true">🎯</span> Smart Study
          </p>
          <span className="rounded-full border border-copper/30 bg-copper-light/70 px-2 py-0.5 font-mono text-[10px] font-medium text-copper-dark">
            Adaptive
          </span>
        </div>
        <p className="mt-2 font-body text-sm text-ink">See what needs your attention next.</p>
      </div>
      <div className="mt-4">
        <Link
          to="/student/smart-study"
          className="inline-flex min-h-[40px] items-center rounded-xl bg-copper px-4 py-2 text-sm font-medium text-oncopper transition-colors hover:bg-copper-dark focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-copper"
        >
          Open Smart Study →
        </Link>
      </div>
    </section>
  );
}
