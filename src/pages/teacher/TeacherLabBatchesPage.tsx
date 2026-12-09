import { useState } from "react";
import { supabase } from "../../lib/supabaseClient";
import { friendlyDbError } from "../../lib/supabaseErrors";
import { useClassTeacher } from "../../contexts/ClassTeacherContext";
import { PageHeader } from "../../components/ui/PageHeader";
import { LoadingState } from "../../components/ui/LoadingState";
import { ErrorState } from "../../components/ui/ErrorState";
import { EmptyState } from "../../components/ui/EmptyState";

interface Batch { id: string; name: string; }
interface Student { id: string; full_name: string; email: string; usn: string | null; }
interface AssignmentRow { student_id: string; lab_batch_id: string; }

const first = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? v[0] ?? null : v ?? null);

// Assignment goes exclusively through assign_lab_batch() (already
// existed pre-16G, already checks is_admin() OR
// is_class_teacher_of_section() itself, already ends the previous
// current assignment and stamps assigned_by = auth.uid()). This page
// has no direct table write to student_lab_batch_assignments at all —
// it's purely a Class Teacher-facing surface for an RPC that already
// supported this.
export function TeacherLabBatchesPage() {
  // Class-teacher sections come from the shared ClassTeacherProvider
  // (one lookup per session) instead of a per-page query.
  const { status: sectionsStatus, sections, error: sectionsError, retry: retrySections } = useClassTeacher();
  const [sectionId, setSectionId] = useState("");
  const [batches, setBatches] = useState<Batch[]>([]);
  const [roster, setRoster] = useState<Student[]>([]);
  const [assignments, setAssignments] = useState<AssignmentRow[]>([]);
  const [rosterLoading, setRosterLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [savingStudentId, setSavingStudentId] = useState<string | null>(null);


  async function loadRoster(sec: string) {
    if (!supabase) return;
    setRosterLoading(true);
    setActionError(null);
    const [batchRes, rosterRes, assignRes] = await Promise.all([
      supabase.from("lab_batches").select("id, name").eq("section_id", sec).order("name"),
      supabase.from("student_assignments").select("users(id, full_name, email, usn)").eq("section_id", sec).eq("is_current", true),
      supabase.from("student_lab_batch_assignments").select("student_id, lab_batch_id").eq("section_id", sec).eq("is_current", true),
    ]);
    setRosterLoading(false);
    setBatches((batchRes.data ?? []) as Batch[]);
    const rawRoster = (rosterRes.data ?? []).map((r: any) => first<Student>(r.users)).filter(Boolean) as Student[];
    const sortedRoster = [...rawRoster].sort(
      (a, b) =>
        (a.full_name || "").localeCompare(b.full_name || "") ||
        (a.usn ?? a.email ?? "").localeCompare(b.usn ?? b.email ?? "")
    );
    setRoster(sortedRoster);
    setAssignments((assignRes.data ?? []) as AssignmentRow[]);
  }

  function selectSection(id: string) {
    setSectionId(id);
    if (id) loadRoster(id);
  }

  async function assign(studentId: string, batchId: string) {
    if (!supabase || !batchId) return;
    setSavingStudentId(studentId);
    setActionError(null);
    const { error: err } = await supabase.rpc("assign_lab_batch", { p_student_id: studentId, p_lab_batch_id: batchId });
    setSavingStudentId(null);
    if (err) { setActionError(friendlyDbError(err, "Lab batch assignment")); return; }
    await loadRoster(sectionId);
  }

  async function unassign(studentId: string) {
    if (!supabase) return;
    setSavingStudentId(studentId);
    setActionError(null);
    const { error: err } = await supabase.rpc("unassign_lab_batch", {
      p_student_id: studentId,
      p_section_id: sectionId,
    });
    setSavingStudentId(null);
    if (err) { setActionError(friendlyDbError(err, "Lab batch unassignment")); return; }
    await loadRoster(sectionId);
  }

  if (sectionsStatus === "error") return <ErrorState message={sectionsError ?? "Couldn't load your class-teacher sections."} onRetry={retrySections} />;
  if (sectionsStatus !== "ready") return <LoadingState label="Loading your class-teacher sections…" />;

  return (
    <div className="space-y-4 pb-6">
      <div className="glass-surface rounded-2xl p-4 sm:p-5">
        <PageHeader
          title="Lab Batches"
          subtitle="Assign students in your section to a lab batch."
          badge={
            <span className="inline-flex items-center gap-1.5 rounded-full border border-copper/30 bg-copper-light/70 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-widest text-copper-dark">
              <span className="h-1.5 w-1.5 rounded-full bg-copper" aria-hidden="true" />
              Class Teacher Ops
            </span>
          }
        />
      </div>

      {sections.length === 0 ? (
        <EmptyState title="You're not a Class Teacher yet" message="This page is only for sections where you're assigned as Class Teacher." />
      ) : (
        <>
          <div className="glass-surface rounded-2xl p-4">
            <select value={sectionId} onChange={(e) => selectSection(e.target.value)} className="rounded-xl border border-line bg-field px-3 py-2 text-sm text-ink focus:border-copper focus:outline-none">
              <option value="">Select section</option>
              {sections.map((s) => <option key={s.id} value={s.id}>Section {s.name}</option>)}
            </select>
          </div>

          {actionError && <p className="rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger" role="alert">{actionError}</p>}

          {!sectionId ? null : rosterLoading ? (
            <LoadingState label="Loading roster…" />
          ) : batches.length === 0 ? (
            <EmptyState title="No lab batches configured for this section." message="Ask your Super Admin to create lab batches first." />
          ) : roster.length === 0 ? (
            <EmptyState title="No students assigned to this section." message="" />
          ) : (
            <div className="space-y-2">
              {roster.map((s) => {
                const current = assignments.find((a) => a.student_id === s.id);
                return (
                  <div key={s.id} className="glass-card flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-3 text-sm">
                    <div>
                      <p className="font-medium text-ink">{s.full_name || s.email}</p>
                      <p className="font-mono text-xs text-inkmuted">{s.usn ?? s.email}</p>
                    </div>
                    <select
                      value={current?.lab_batch_id ?? ""}
                      onChange={(e) => {
                        if (e.target.value) {
                          assign(s.id, e.target.value);
                        } else if (current) {
                          unassign(s.id);
                        }
                      }}
                      disabled={savingStudentId === s.id}
                      className="rounded-xl border border-line bg-field px-2.5 py-1.5 text-xs text-ink focus:border-copper focus:outline-none"
                    >
                      <option value="">{current ? "Unassign (No batch)" : "Not assigned"}</option>
                      {batches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                    </select>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
