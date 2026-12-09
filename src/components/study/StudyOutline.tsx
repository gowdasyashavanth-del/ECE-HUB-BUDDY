import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { PageHeader } from "../ui/PageHeader";
import { LoadingState } from "../ui/LoadingState";
import { ErrorState } from "../ui/ErrorState";
import { EmptyState } from "../ui/EmptyState";
import { getStudentSubjects, type StudentSubjectRow } from "../../lib/analytics";
import { getOutline, studyUrl, type OutlineRow } from "../../lib/study";
import { NotFound, ProgressBar } from "./StudyParts";

export function StudyOutline({ subjectId }: { subjectId: string }) {
  const [rows, setRows] = useState<OutlineRow[] | null>(null);
  const [subject, setSubject] = useState<StudentSubjectRow | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [key, setKey] = useState(0);
  const retry = useCallback(() => setKey((k) => k + 1), []);

  useEffect(() => {
    let cancelled = false;
    setRows(null); setSubject(null); setError(null);
    Promise.all([getOutline(subjectId), getStudentSubjects()]).then(([o, s]) => {
      if (cancelled) return;
      const err = o.error ?? s.error;
      if (err) { setError(err); return; }
      setSubject(s.data.find((x) => x.subject_id === subjectId) ?? null);
      setRows(o.data);
    });
    return () => { cancelled = true; };
  }, [subjectId, key]);

  const units = useMemo(() => {
    const map = new Map<string, { id: string; name: string; topics: OutlineRow[] }>();
    for (const r of rows ?? []) {
      const u = map.get(r.unit_id) ?? { id: r.unit_id, name: r.unit_name, topics: [] };
      u.topics.push(r);
      map.set(r.unit_id, u);
    }
    return Array.from(map.values());
  }, [rows]);

  if (error) return <ErrorState message={error} onRetry={retry} />;
  if (rows === null) return <LoadingState label="Loading subject…" />;
  // Not enrolled / nonexistent are deliberately indistinguishable.
  if (!subject) return <NotFound what="subject" />;

  return (
    <div className="space-y-4 pb-6">
      <div className="glass-surface rounded-2xl p-4 sm:p-5">
        <PageHeader
          title={subject.subject_name}
          subtitle="Choose a topic to open its study workspace."
          badge={
            <span className="inline-flex items-center gap-1.5 rounded-full border border-trace/30 bg-trace-light/70 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-widest text-trace-dark">
              <span className="h-1.5 w-1.5 rounded-full bg-trace" aria-hidden="true" />
              Subject Outline
            </span>
          }
          action={
            <Link to={studyUrl()} className="inline-flex min-h-[38px] items-center rounded-xl border border-line bg-paper/70 px-3 py-1.5 text-xs font-medium text-copper-dark hover:border-copper">
              ← All subjects
            </Link>
          }
        />
      </div>

      {units.length === 0 ? (
        <EmptyState title="No topics yet" message="Your teacher hasn't added units and topics for this subject yet." />
      ) : (
        <div className="space-y-4">
          {units.map((u) => (
            <section key={u.id} className="glass-surface rounded-2xl p-4 sm:p-5" aria-label={u.name}>
              <h2 className="mb-3 font-display text-sm font-semibold text-ink">{u.name}</h2>
              <ul className="space-y-2">
                {u.topics.map((t) => (
                  <li key={t.topic_id}>
                    <Link
                      to={studyUrl({ subject: subjectId, unit: u.id, topic: t.topic_id })}
                      className="block rounded-xl border border-line/80 bg-paper/60 px-3.5 py-2.5 transition-colors hover:border-copper/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-copper"
                    >
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="min-w-0 break-words text-sm font-medium text-ink">{t.topic_name}</span>
                        <span className="shrink-0 font-mono text-xs text-trace-dark">{t.progress_pct}%</span>
                      </div>
                      <div className="mt-1.5"><ProgressBar pct={t.progress_pct} label={`${t.topic_name} progress`} /></div>
                      <p className="mt-1.5 text-xs text-inkmuted">
                        {t.content_total === 0 ? "No content published yet" : `${t.content_done}/${t.content_total} content completed`}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
