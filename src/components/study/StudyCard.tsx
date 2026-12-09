import { Link } from "react-router-dom";
import { ContinueStudying } from "./ContinueStudying";
import { studyUrl } from "../../lib/study";

// Dashboard entry point.
export function StudyCard() {
  return (
    <section
      className="glass-card flex h-full flex-col justify-between rounded-2xl p-4 transition-colors hover:border-copper/60"
      aria-labelledby="study-card-title"
    >
      <div>
        <div className="flex items-center justify-between gap-2">
          <p id="study-card-title" className="font-mono text-[11px] font-semibold uppercase tracking-widest text-trace-dark">
            <span aria-hidden="true">📚</span> Study Mode
          </p>
          <span className="rounded-full border border-trace/30 bg-trace-light/70 px-2 py-0.5 font-mono text-[10px] font-medium text-trace-dark">
            Workspace
          </span>
        </div>
        <p className="mt-2 font-body text-sm text-ink">Continue learning from your subjects.</p>
        <div className="mt-2.5 text-xs text-inkmuted">
          <ContinueStudying fallback="Choose a topic to begin." />
        </div>
      </div>
      <div className="mt-4">
        <Link
          to={studyUrl()}
          className="inline-flex min-h-[40px] items-center rounded-xl border border-copper/40 bg-copper-light/60 px-4 py-2 text-sm font-medium text-copper-dark transition-colors hover:bg-copper hover:text-oncopper focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-copper"
        >
          Start Studying →
        </Link>
      </div>
    </section>
  );
}
