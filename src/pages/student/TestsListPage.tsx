import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../../lib/supabaseClient";
import { friendlyDbError } from "../../lib/supabaseErrors";
import { PageHeader } from "../../components/ui/PageHeader";
import { LoadingState } from "../../components/ui/LoadingState";
import { ErrorState } from "../../components/ui/ErrorState";
import { EmptyState } from "../../components/ui/EmptyState";

interface TestRow {
  id: string; title: string; duration_min: number | null;
  subjects: { name: string } | null;
}
interface ResultRow { test_id: string; score: number; total: number; created_at: string; }

const first = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? v[0] ?? null : v ?? null);

// No manual subject filtering here at all — tests_select RLS (student_
// enrolled_in_subject + is_published) already ensures this query only
// ever returns tests this student is actually allowed to take.
export function TestsListPage() {
  const [tests, setTests] = useState<TestRow[] | null>(null);
  const [results, setResults] = useState<ResultRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    if (!supabase) return;
    setError(null);
    const { data: testRows, error: testErr } = await supabase
      .from("tests")
      .select("id, title, duration_min, subjects(name)")
      .eq("is_published", true);
    if (testErr) { setError(friendlyDbError(testErr, "Tests")); return; }
    setTests((testRows ?? []) as unknown as TestRow[]);

    const { data: resultRows, error: resultErr } = await supabase
      .from("results")
      .select("test_id, score, total, created_at")
      .order("created_at", { ascending: false });
    if (resultErr) { setError(friendlyDbError(resultErr, "Results")); return; }
    setResults(resultRows ?? []);
  }

  useEffect(() => {
    load();
  }, []);

  function bestResultFor(testId: string): ResultRow | null {
    const attempts = results.filter((r) => r.test_id === testId);
    if (attempts.length === 0) return null;
    return attempts.reduce((best, r) => (r.score / r.total > best.score / best.total ? r : best));
  }

  return (
    <div className="space-y-4 pb-6">
      <div className="glass-surface rounded-2xl p-4 sm:p-5">
        <PageHeader
          title="Tests"
          subtitle="Tests available for your enrolled subjects."
          badge={
            <span className="inline-flex items-center gap-1.5 rounded-full border border-copper/30 bg-copper-light/70 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-widest text-copper-dark">
              <span className="h-1.5 w-1.5 rounded-full bg-copper" aria-hidden="true" />
              Assessments
            </span>
          }
          action={
            tests !== null ? (
              <span className="rounded-full border border-line bg-paper/70 px-2.5 py-1 font-mono text-[11px] text-inkmuted">
                {tests.length} available
              </span>
            ) : undefined
          }
        />
      </div>

      {error && <ErrorState message={error} onRetry={load} />}
      {!error && tests === null && <LoadingState label="Loading tests…" />}
      {!error && tests !== null && tests.length === 0 && (
        <EmptyState title="No tests available yet" message="Your teachers haven't published any tests for your subjects yet." />
      )}

      {!error && tests !== null && tests.length > 0 && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {tests.map((t) => {
            const best = bestResultFor(t.id);
            return (
              <div key={t.id} className="glass-card flex flex-col justify-between rounded-2xl p-4 transition-colors hover:border-copper/60">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-mono text-[10.5px] uppercase tracking-wider text-inkmuted">
                      {first<{ name: string }>(t.subjects as never)?.name ?? "—"}
                    </p>
                    <span className="shrink-0 rounded-full border border-line bg-paper/70 px-2 py-0.5 font-mono text-[10px] text-inkmuted">
                      {t.duration_min ? `${t.duration_min} min` : "No time limit"}
                    </span>
                  </div>
                  <p className="mt-1.5 font-body text-sm font-semibold text-ink">{t.title}</p>
                  {best && (
                    <p className="mt-2 inline-flex rounded-full border border-trace/30 bg-trace-light/70 px-2.5 py-0.5 font-mono text-[11px] font-medium text-trace-dark">
                      Best: {best.score}/{best.total}
                    </p>
                  )}
                </div>
                <div className="mt-4">
                  <Link
                    to={`/student/tests/${t.id}`}
                    className="inline-flex min-h-[38px] items-center rounded-xl bg-copper px-3.5 py-1.5 text-xs font-medium text-oncopper transition-colors hover:bg-copper-dark focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-copper"
                  >
                    {best ? "Retake Test →" : "Start Test →"}
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
