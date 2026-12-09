import { useCallback, useEffect, useRef, useState } from "react";
import { PageHeader } from "../../components/ui/PageHeader";
import { LoadingState } from "../../components/ui/LoadingState";
import { EmptyState } from "../../components/ui/EmptyState";
import { RecommendationCard } from "../../components/smartstudy/RecommendationCard";
import { AcademicSnapshot } from "../../components/smartstudy/AcademicSnapshot";
import { getSmartStudy, type SmartStudyRecommendation } from "../../lib/smartStudy";

// /student/smart-study
// Renders exactly what public.smart_study_overview() returns — in the order
// the database returned it. Zero rows => an honest empty state. A failed
// request => an error with Retry. There is no fallback content of any kind,
// and nothing is stored in the browser.
export function SmartStudyPage() {
  const [recs, setRecs] = useState<SmartStudyRecommendation[] | null>(null); // null = not loaded yet
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const requestId = useRef(0);

  const load = useCallback(async (isRefresh: boolean) => {
    const id = ++requestId.current;
    if (isRefresh) setRefreshing(true);
    else { setRecs(null); }
    setError(null);
    const res = await getSmartStudy();
    if (id !== requestId.current) return; // a newer request superseded this one
    setRefreshing(false);
    if (res.error) { setError(res.error); if (!isRefresh) setRecs(null); return; }
    setNow(new Date());
    setRecs(res.data);
  }, []);

  useEffect(() => { void load(false); return () => { requestId.current++; }; }, [load]);

  const initialLoading = recs === null && !error;
  // Refresh stays clickable even while a previous refresh is still in
  // flight — a stray click just supersedes it (see requestId in load()).
  const busy = initialLoading;

  return (
    <div className="space-y-4 pb-6">
      <div className="glass-surface rounded-2xl p-4 sm:p-5">
        <PageHeader
          title="Smart Study"
          subtitle="A focused view of what needs your attention next."
          badge={
            <span className="inline-flex items-center gap-1.5 rounded-full border border-copper/30 bg-copper-light/70 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-widest text-copper-dark">
              <span className="h-1.5 w-1.5 rounded-full bg-copper" aria-hidden="true" />
              Adaptive Focus
            </span>
          }
          action={
            <button
              type="button"
              onClick={() => void load(true)}
              disabled={busy}
              aria-busy={refreshing}
              title="Refresh"
              className="inline-flex min-h-[40px] shrink-0 items-center rounded-xl border border-line bg-paper/70 px-3.5 py-2 text-sm font-medium text-ink transition-colors hover:border-copper hover:text-copper-dark focus-visible:outline focus-visible:outline-2 focus-visible:outline-copper disabled:opacity-60"
            >
              {refreshing ? "Refreshing…" : "Refresh"}
            </button>
          }
        />
      </div>

      {recs !== null && !error && <AcademicSnapshot />}

      {recs === null && !error && <LoadingState label="Loading Smart Study…" />}

      {error && (
        <div className="rounded-2xl border border-danger/35 bg-danger/10 px-5 py-4" role="alert">
          <p className="font-display text-sm font-semibold text-danger">Couldn't load Smart Study.</p>
          <p className="mt-1 text-sm text-ink/85">Please try again.</p>
          <button
            type="button"
            onClick={() => void load(recs !== null)}
            className="mt-3 inline-flex min-h-[40px] items-center rounded-xl border border-danger/40 bg-panel/70 px-4 py-2 text-sm font-medium text-danger hover:bg-danger/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-danger"
          >
            Retry
          </button>
        </div>
      )}

      {recs !== null && recs.length === 0 && !error && (
        <EmptyState
          title="You're all caught up."
          message="There are no priority study recommendations from your current academic data right now."
        />
      )}

      {recs !== null && recs.length > 0 && (
        <section aria-label="Study recommendations" className={refreshing ? "opacity-60 transition-opacity" : ""}>
          <ul className="space-y-3">
            {recs.map((r) => <RecommendationCard key={r.rec_id} rec={r} now={now} />)}
          </ul>
        </section>
      )}
    </div>
  );
}
