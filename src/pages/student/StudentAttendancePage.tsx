import { useEffect, useMemo, useState } from "react";
import { supabase } from "../../lib/supabaseClient";
import { useAuth } from "../../contexts/AuthContext";
import { PageHeader } from "../../components/ui/PageHeader";
import { LoadingState } from "../../components/ui/LoadingState";
import { ErrorState } from "../../components/ui/ErrorState";
import { EmptyState } from "../../components/ui/EmptyState";

interface Rec {
  id: string;
  subject_id: string;
  attendance_date: string;
  status: "present" | "absent" | "late" | "excused";
}
interface Subject { id: string; name: string; code: string | null; }

// Attendance % here counts ONLY "present" recorded sessions over ALL
// recorded sessions (present+absent+late+excused) — late/excused are
// shown as their own counts but are not folded into "present" unless
// a future requirement says otherwise. This is a percentage of
// RECORDED sessions, not of scheduled timetable periods — there is no
// attendance-session/timetable link in this schema, so "100%" here
// means "100% of the sessions a teacher has actually recorded so far",
// not "never missed a class that was ever scheduled."
export function StudentAttendancePage() {
  const { profile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [records, setRecords] = useState<Rec[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);

  useEffect(() => {
    async function load() {
      if (!supabase || !profile) return;
      setError(null);
      const [rec, subj] = await Promise.all([
        supabase
          .from("attendance_records")
          .select("id, subject_id, attendance_date, status")
          .eq("student_id", profile.id)
          .order("attendance_date", { ascending: false }),
        supabase.from("subjects").select("id, name, code"),
      ]);
      setLoading(false);
      if (rec.error) {
        setError("We couldn't load your attendance. Please try again.");
        return;
      }
      setRecords((rec.data ?? []) as Rec[]);
      setSubjects(subj.data ?? []);
    }
    load();
  }, [profile]);

  const bySubject = useMemo(() => {
    const map = new Map<string, Rec[]>();
    records.forEach((r) => {
      const list = map.get(r.subject_id) ?? [];
      list.push(r);
      map.set(r.subject_id, list);
    });
    return map;
  }, [records]);

  function pct(recs: Rec[]) {
    if (recs.length === 0) return null;
    const present = recs.filter((r) => r.status === "present").length;
    return Math.round((present / recs.length) * 1000) / 10;
  }

  const overallPct = pct(records);
  const totalPresent = records.filter((r) => r.status === "present").length;
  const totalAbsent = records.filter((r) => r.status === "absent").length;
  const totalLate = records.filter((r) => r.status === "late").length;
  const totalExcused = records.filter((r) => r.status === "excused").length;

  const statusBadgeClass: Record<Rec["status"], string> = {
    present: "border-trace/30 bg-trace-light/70 text-trace-dark",
    absent: "border-danger/30 bg-danger/10 text-danger",
    late: "border-copper/30 bg-copper-light/70 text-copper-dark",
    excused: "border-line bg-paper/80 text-inkmuted",
  };

  if (error) return <ErrorState message={error} />;
  if (loading) return <LoadingState label="Loading your attendance…" />;

  return (
    <div className="space-y-4 pb-6">
      <div className="glass-surface rounded-2xl p-4 sm:p-5">
        <PageHeader
          title="My Attendance"
          subtitle="Based on attendance sessions recorded by your teachers so far."
          badge={
            <span className="inline-flex items-center gap-1.5 rounded-full border border-trace/30 bg-trace-light/70 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-widest text-trace-dark">
              <span className="h-1.5 w-1.5 rounded-full bg-trace" aria-hidden="true" />
              Attendance Log
            </span>
          }
        />
      </div>

      {records.length === 0 ? (
        <EmptyState title="No attendance records found." message="Once your teachers start recording attendance, it will appear here." />
      ) : (
        <>
          <section className="glass-surface rounded-2xl p-4 sm:p-5" aria-label="Overall attendance">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="font-mono text-[11px] font-semibold uppercase tracking-widest text-inkmuted">
                  Overall Attendance
                </p>
                <div className="mt-1 flex items-baseline gap-3">
                  <p className="font-display text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
                    {overallPct}%
                  </p>
                  <p className="font-mono text-xs text-inkmuted">
                    {records.length} recorded session{records.length === 1 ? "" : "s"}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2 sm:gap-3">
                <div className="rounded-xl border border-line/80 bg-paper/65 px-2.5 py-2 text-center">
                  <p className="font-mono text-sm font-semibold text-trace-dark">{totalPresent}</p>
                  <p className="font-mono text-[10px] uppercase tracking-wider text-inkmuted">Present</p>
                </div>
                <div className="rounded-xl border border-line/80 bg-paper/65 px-2.5 py-2 text-center">
                  <p className="font-mono text-sm font-semibold text-danger">{totalAbsent}</p>
                  <p className="font-mono text-[10px] uppercase tracking-wider text-inkmuted">Absent</p>
                </div>
                <div className="rounded-xl border border-line/80 bg-paper/65 px-2.5 py-2 text-center">
                  <p className="font-mono text-sm font-semibold text-copper-dark">{totalLate}</p>
                  <p className="font-mono text-[10px] uppercase tracking-wider text-inkmuted">Late</p>
                </div>
                <div className="rounded-xl border border-line/80 bg-paper/65 px-2.5 py-2 text-center">
                  <p className="font-mono text-sm font-semibold text-ink">{totalExcused}</p>
                  <p className="font-mono text-[10px] uppercase tracking-wider text-inkmuted">Excused</p>
                </div>
              </div>
            </div>

            {overallPct !== null && (
              <div className="mt-3.5 h-2 w-full overflow-hidden rounded-full bg-paper">
                <div className="h-full rounded-full bg-trace" style={{ width: `${overallPct}%` }} />
              </div>
            )}
          </section>

          <section className="glass-surface rounded-2xl p-4" aria-label="Subject-wise attendance">
            <p className="mb-3 font-mono text-[11px] font-semibold uppercase tracking-widest text-inkmuted">
              Subject-wise Breakdown
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              {Array.from(bySubject.entries()).map(([subjectId, recs]) => {
                const subject = subjects.find((s) => s.id === subjectId);
                const present = recs.filter((r) => r.status === "present").length;
                const absent = recs.filter((r) => r.status === "absent").length;
                const late = recs.filter((r) => r.status === "late").length;
                const excused = recs.filter((r) => r.status === "excused").length;
                const subjectPct = pct(recs);
                return (
                  <div key={subjectId} className="rounded-xl border border-line/85 bg-paper/60 p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-ink">{subject?.name ?? "—"}</p>
                        {subject?.code && <p className="font-mono text-[11px] text-inkmuted">{subject.code}</p>}
                      </div>
                      <span className="shrink-0 rounded-full border border-copper/30 bg-copper-light/70 px-2.5 py-0.5 font-mono text-xs font-semibold text-copper-dark">
                        {subjectPct}%
                      </span>
                    </div>
                    {subjectPct !== null && (
                      <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-panel">
                        <div className="h-full rounded-full bg-trace" style={{ width: `${subjectPct}%` }} />
                      </div>
                    )}
                    <div className="mt-3 grid grid-cols-4 gap-1.5 text-center text-xs">
                      <div className="rounded-lg border border-line/70 bg-panel/70 py-1.5">
                        <p className="font-mono font-semibold text-ink">{present}</p>
                        <p className="text-[10px] text-inkmuted">Present</p>
                      </div>
                      <div className="rounded-lg border border-line/70 bg-panel/70 py-1.5">
                        <p className="font-mono font-semibold text-ink">{absent}</p>
                        <p className="text-[10px] text-inkmuted">Absent</p>
                      </div>
                      <div className="rounded-lg border border-line/70 bg-panel/70 py-1.5">
                        <p className="font-mono font-semibold text-ink">{late}</p>
                        <p className="text-[10px] text-inkmuted">Late</p>
                      </div>
                      <div className="rounded-lg border border-line/70 bg-panel/70 py-1.5">
                        <p className="font-mono font-semibold text-ink">{excused}</p>
                        <p className="text-[10px] text-inkmuted">Excused</p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="glass-card rounded-2xl p-4" aria-label="Attendance history">
            <p className="mb-3 font-mono text-[11px] font-semibold uppercase tracking-widest text-inkmuted">
              Session History
            </p>
            <div className="space-y-1.5">
              {records.map((r) => {
                const subject = subjects.find((s) => s.id === r.subject_id);
                return (
                  <div
                    key={r.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-line/80 bg-paper/60 px-3 py-2 text-sm"
                  >
                    <span className="shrink-0 font-mono text-xs text-inkmuted">
                      {new Date(r.attendance_date).toLocaleDateString()}
                    </span>
                    <span className="min-w-0 flex-1 truncate font-medium text-ink">
                      {subject?.name ?? "—"}
                    </span>
                    <span
                      className={`shrink-0 rounded-full border px-2 py-0.5 font-mono text-[11px] capitalize ${statusBadgeClass[r.status]}`}
                    >
                      {r.status}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
