import { useEffect, useMemo, useState } from "react";
import { supabase } from "../../lib/supabaseClient";
import { friendlyDbError } from "../../lib/supabaseErrors";
import { useDebounce } from "../../hooks/useDebounce";
import { PageHeader } from "../../components/ui/PageHeader";
import { LoadingState } from "../../components/ui/LoadingState";
import { ErrorState } from "../../components/ui/ErrorState";
import { EmptyState } from "../../components/ui/EmptyState";

interface FormulaRow {
  id: string; name: string; expression: string; description: string | null; example: string | null;
  subjects: { name: string } | null;
}

// Deliberately no subject_id filter in this query at all. RLS's
// student_enrolled_in_subject() check on the `formulas` table means
// a plain, unfiltered select already only returns formulas for
// subjects this student is actually enrolled in — nothing here does
// that filtering; the database does. Changing the URL or any local
// state can't reveal another subject's formulas, because there's no
// client-side filter to bypass in the first place.
export function FormulaHubPage() {
  const [rows, setRows] = useState<FormulaRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 250);

  async function load() {
    if (!supabase) return;
    setError(null);
    const { data, error: err } = await supabase
      .from("formulas")
      .select("id, name, expression, description, example, subjects(name)")
      .order("name");
    if (err) {
      setError(friendlyDbError(err, "Formulas"));
      return;
    }
    setRows((data ?? []) as unknown as FormulaRow[]);
  }

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    if (!rows) return null;
    const q = debouncedSearch.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) => r.name.toLowerCase().includes(q) || r.expression.toLowerCase().includes(q)
    );
  }, [rows, debouncedSearch]);

  return (
    <div className="space-y-4 pb-6">
      <div className="glass-surface rounded-2xl p-4 sm:p-5">
        <PageHeader
          title="Formula Hub"
          subtitle="Formulas for your enrolled subjects."
          badge={
            <span className="inline-flex items-center gap-1.5 rounded-full border border-copper/30 bg-copper-light/70 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-widest text-copper-dark">
              <span className="h-1.5 w-1.5 rounded-full bg-copper" aria-hidden="true" />
              Reference
            </span>
          }
          action={
            rows !== null ? (
              <span className="rounded-full border border-line bg-paper/70 px-2.5 py-1 font-mono text-[11px] text-inkmuted">
                {rows.length} formula{rows.length === 1 ? "" : "s"}
              </span>
            ) : undefined
          }
        />

        <div className="mt-1">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search formulas…"
            aria-label="Search formulas"
            className="w-full max-w-sm rounded-xl border border-line bg-panel px-3.5 py-2 text-sm focus:border-copper focus:outline-none"
          />
        </div>
      </div>

      {error && <ErrorState message={error} onRetry={load} />}
      {!error && rows === null && <LoadingState label="Loading formulas…" />}
      {!error && rows !== null && rows.length === 0 && (
        <EmptyState title="No formulas yet" message="Your teachers haven't added formulas for your subjects yet." />
      )}
      {!error && filtered && filtered.length > 0 && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {filtered.map((f) => (
            <div key={f.id} className="glass-card rounded-2xl p-4">
              <p className="font-mono text-[10.5px] uppercase tracking-wider text-inkmuted">{f.subjects?.name ?? "—"}</p>
              <p className="mt-1 font-body text-sm font-semibold text-ink">{f.name}</p>
              <div className="mt-2 overflow-x-auto rounded-xl border border-line/75 bg-paper/70 px-3 py-2">
                <p className="font-mono text-sm sm:text-base text-copper-dark break-words">{f.expression}</p>
              </div>
              {f.description && <p className="mt-2 text-xs leading-relaxed text-inkmuted">{f.description}</p>}
            </div>
          ))}
        </div>
      )}
      {!error && filtered && filtered.length === 0 && rows && rows.length > 0 && (
        <EmptyState title={`No formulas match "${search}"`} message="Try a different formula name or expression." />
      )}
    </div>
  );
}
