import { useEffect, useMemo, useState } from "react";
import { supabase } from "../../lib/supabaseClient";
import { useAuth } from "../../contexts/AuthContext";
import { PageHeader } from "../../components/ui/PageHeader";
import { LoadingState } from "../../components/ui/LoadingState";
import { ErrorState } from "../../components/ui/ErrorState";
import { EmptyState } from "../../components/ui/EmptyState";
import {
  OFFICIAL_TIMETABLE_COLUMNS,
  TIMETABLE_DAYS,
  DAY_NAMES,
  rangesOverlap,
  formatTimeRange12,
} from "../../lib/timetableSlots";

interface Entry {
  id: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
  subject_id: string | null;
  teacher_id: string | null;
  room: string | null;
  lab_batch_id: string | null;
  block_type: string;
  label: string | null;
}

const first = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? v[0] ?? null : v ?? null);
const DAYS = TIMETABLE_DAYS; // Monday..Saturday [1, 2, 3, 4, 5, 6]

export function StudentTimetablePage() {
  const { profile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sectionName, setSectionName] = useState<string | null>(null);
  const [myBatchId, setMyBatchId] = useState<string | null>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [subjects, setSubjects] = useState<{ id: string; name: string; code: string | null }[]>([]);
  const [teachers, setTeachers] = useState<{ id: string; full_name: string; email: string }[]>([]);
  const [batches, setBatches] = useState<{ id: string; name: string }[]>([]);

  useEffect(() => {
    async function load() {
      if (!supabase || !profile) return;
      setError(null);
      const sa = await supabase
        .from("student_assignments")
        .select("section_id, sections(name)")
        .eq("student_id", profile.id)
        .eq("is_current", true)
        .maybeSingle();

      if (sa.error) {
        setLoading(false);
        setError("We couldn't load your timetable. Please try again.");
        return;
      }
      if (!sa.data) {
        setLoading(false);
        return;
      }
      const sectionId = sa.data.section_id as string;
      setSectionName(first<{ name: string }>(sa.data.sections)?.name ?? null);

      const [batchRow, ent, subj, t, lb] = await Promise.all([
        supabase
          .from("student_lab_batch_assignments")
          .select("lab_batch_id")
          .eq("student_id", profile.id)
          .eq("is_current", true)
          .maybeSingle(),
        supabase
          .from("timetable_entries")
          .select("id, day_of_week, start_time, end_time, subject_id, teacher_id, room, lab_batch_id, block_type, label")
          .eq("section_id", sectionId)
          .eq("is_current", true),
        supabase.from("subjects").select("id, name, code"),
        supabase.from("users").select("id, full_name, email").eq("role", "teacher"),
        supabase.from("lab_batches").select("id, name"),
      ]);
      setLoading(false);
      if (ent.error) {
        setError("We couldn't load your timetable. Please try again.");
        return;
      }
      setMyBatchId(batchRow.data?.lab_batch_id ?? null);
      setEntries((ent.data ?? []) as Entry[]);
      setSubjects(subj.data ?? []);
      setTeachers(t.data ?? []);
      setBatches(lb.data ?? []);
    }
    load();
  }, [profile]);

  // Personalize lab periods to the student's assigned lab batch
  const visibleEntries = useMemo(
    () => entries.filter((e) => e.block_type !== "lab" || (myBatchId && e.lab_batch_id === myBatchId)),
    [entries, myBatchId]
  );

  function entriesForSlot(day: number, start: string, end: string) {
    return visibleEntries.filter(
      (e) => e.day_of_week === day && rangesOverlap(e.start_time.slice(0, 5), e.end_time.slice(0, 5), start, end)
    );
  }

  function describe(e: Entry) {
    const subject = subjects.find((s) => s.id === e.subject_id);
    const teacher = teachers.find((t) => t.id === e.teacher_id);
    const batch = batches.find((b) => b.id === e.lab_batch_id);

    if (e.block_type === "break") return <span className="font-semibold text-copper-dark text-xs">{e.label || "Break"}</span>;
    if (e.block_type === "activity" || e.block_type === "other") return <span className="font-bold text-xs text-ink leading-tight">{e.label || e.block_type}</span>;

    const subjectDisplay = subject ? (subject.code || subject.name) : (e.label || "—");

    return (
      <div className="flex flex-col items-center justify-center text-center leading-tight w-full">
        <p className="font-bold text-xs text-ink tracking-tight break-words">
          {subjectDisplay}{batch ? <span className="text-[10px] text-copper-dark font-normal"> · {batch.name}</span> : ""}
        </p>
        {teacher && (
          <p className="mt-1 text-[11px] font-medium text-inkmuted truncate max-w-full" title={teacher.full_name || teacher.email}>
            {teacher.full_name || teacher.email}
          </p>
        )}
        {e.room && (
          <p className="mt-1 rounded border border-copper/25 bg-copper-light/60 px-1.5 py-0.5 text-[10px] font-mono font-semibold text-copper-dark uppercase tracking-wider">
            {e.room}
          </p>
        )}
      </div>
    );
  }

  if (error) return <ErrorState message={error} />;
  if (loading) return <LoadingState label="Loading your timetable…" />;

  if (!sectionName) {
    return (
      <div className="space-y-4">
        <PageHeader
          title="My Timetable"
          badge={
            <span className="inline-flex items-center gap-1.5 rounded-full border border-copper/30 bg-copper-light/70 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-widest text-copper-dark">
              <span className="h-1.5 w-1.5 rounded-full bg-copper" aria-hidden="true" />
              Schedule
            </span>
          }
        />
        <EmptyState title="No section assigned yet" message="Once your Super Admin assigns you to a section, your timetable will appear here." />
      </div>
    );
  }

  const batchName = myBatchId ? batches.find((b) => b.id === myBatchId)?.name ?? "" : "";

  return (
    <div className="space-y-4 pb-6">
      <div className="glass-surface rounded-2xl p-4 sm:p-5">
        <PageHeader
          title="My Timetable"
          subtitle={`Section ${sectionName}${batchName ? ` · Batch ${batchName}` : ""}`}
          badge={
            <span className="inline-flex items-center gap-1.5 rounded-full border border-copper/30 bg-copper-light/70 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-widest text-copper-dark">
              <span className="h-1.5 w-1.5 rounded-full bg-copper" aria-hidden="true" />
              Weekly Schedule
            </span>
          }
        />
      </div>

      {visibleEntries.length === 0 ? (
        <EmptyState title="No timetable has been created for this section yet" message="Check back once your Super Admin sets up the schedule." />
      ) : (
        <>
          {/* Desktop / Tablet Official Academic Timetable Grid */}
          <div className="hidden sm:block glass-surface overflow-hidden rounded-2xl">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1020px] border-collapse text-xs">
                <thead>
                  <tr className="bg-paper/75">
                    <th className="w-28 min-w-[100px] border-b border-r border-line p-2.5 text-center font-mono text-[11px] font-bold uppercase tracking-wider text-ink">
                      DAY
                    </th>
                    {OFFICIAL_TIMETABLE_COLUMNS.map((col, idx) => {
                      if (col.type === "break") {
                        return (
                          <th
                            key={col.label}
                            className="w-24 min-w-[88px] border-b border-r border-copper/30 bg-copper-light/65 px-2 py-2 text-center select-none"
                          >
                            <div className="font-extrabold text-[11px] text-copper-dark uppercase tracking-widest">
                              {col.label}
                            </div>
                            <div className="mt-0.5 text-[9px] font-mono font-bold leading-tight text-copper-dark/90">
                              {formatTimeRange12(col.start, col.end)}
                            </div>
                          </th>
                        );
                      }
                      return (
                        <th
                          key={idx}
                          className="min-w-[125px] border-b border-r border-line p-2 text-center"
                        >
                          <div className="font-mono text-[11px] font-semibold text-ink whitespace-nowrap">
                            {formatTimeRange12(col.start, col.end)}
                          </div>
                          <div className="text-[10px] font-medium text-inkmuted uppercase tracking-wider mt-0.5">
                            {col.label}
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {DAYS.map((d, dayIdx) => (
                    <tr key={d} className="hover:bg-paper/35 transition-colors">
                      {/* Day Column */}
                      <td className="border-b border-r border-line bg-paper/55 px-3 py-3 text-center font-mono font-bold text-xs text-ink uppercase tracking-wider whitespace-nowrap align-middle">
                        {DAY_NAMES[d]}
                      </td>

                      {/* Slots */}
                      {OFFICIAL_TIMETABLE_COLUMNS.map((col, colIdx) => {
                        if (col.type === "break") {
                          if (dayIdx === 0) {
                            return (
                              <td
                                key={col.label}
                                rowSpan={DAYS.length}
                                className="w-24 min-w-[88px] border-b border-r border-copper/25 bg-copper-light/45 text-center align-middle select-none p-0"
                              >
                                <div className="flex h-full flex-col items-center justify-center py-6">
                                  <span className="font-mono font-extrabold text-xs uppercase tracking-widest text-copper-dark [writing-mode:vertical-rl] rotate-180">
                                    {col.label}
                                  </span>
                                </div>
                              </td>
                            );
                          }
                          return null;
                        }

                        // Regular Period Slot with robust content-driven sizing
                        const cellEntries = entriesForSlot(d, col.start, col.end);
                        return (
                          <td
                            key={colIdx}
                            className="min-w-[125px] max-w-[160px] border-b border-r border-line px-2 py-2.5 align-middle"
                          >
                            {cellEntries.length === 0 ? (
                              <div className="min-h-[76px] w-full" />
                            ) : (
                              <div className="space-y-1.5">
                                {cellEntries.map((e) => (
                                  <div
                                    key={e.id}
                                    className="w-full min-h-[76px] rounded-xl border border-line/85 bg-paper/70 p-2 text-center flex flex-col justify-center items-center"
                                  >
                                    {describe(e)}
                                  </div>
                                ))}
                              </div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Purpose-Built Day Timetable */}
          <MobileDayView
            days={DAYS}
            entriesForSlot={entriesForSlot}
            subjects={subjects}
            teachers={teachers}
            batches={batches}
          />
        </>
      )}
    </div>
  );
}

/**
 * Compact, purpose-built mobile timetable view (single-level cards, compact break strips, lightweight free periods)
 */
function MobileDayView({
  days,
  entriesForSlot,
  subjects,
  teachers,
  batches,
}: {
  days: number[];
  entriesForSlot: (day: number, start: string, end: string) => Entry[];
  subjects: { id: string; name: string; code: string | null }[];
  teachers: { id: string; full_name: string; email: string }[];
  batches: { id: string; name: string }[];
}) {
  const [activeDay, setActiveDay] = useState(days[0]);

  return (
    <div className="sm:hidden">
      {/* Horizontal day selector (scrollable, accessible all 6 days, no clipping) */}
      <div className="mb-3 flex items-center gap-1.5 overflow-x-auto pb-1.5 pt-0.5 no-scrollbar [-webkit-overflow-scrolling:touch]" role="tablist" aria-label="Select day">
        {days.map((d) => {
          const isActive = activeDay === d;
          return (
            <button
              key={d}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveDay(d)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-copper ${
                isActive
                  ? "bg-copper text-oncopper shadow-sm"
                  : "glass-card text-ink hover:border-copper/70"
              }`}
            >
              {DAY_NAMES[d]}
            </button>
          );
        })}
      </div>

      {/* Vertical period list */}
      <div className="space-y-2">
        {OFFICIAL_TIMETABLE_COLUMNS.map((col, idx) => {
          // Compact high-contrast break strip using theme tokens
          if (col.type === "break") {
            return (
              <div
                key={idx}
                className="flex items-center justify-between rounded-xl border border-copper/35 bg-copper-light/70 px-3 py-2 text-xs font-bold text-copper-dark"
              >
                <div className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-copper" aria-hidden="true" />
                  <span className="uppercase tracking-wider text-[11px] font-extrabold text-copper-dark">
                    {col.label}
                  </span>
                </div>
                <span className="font-mono text-[11px] font-semibold text-copper-dark">
                  {formatTimeRange12(col.start, col.end)}
                </span>
              </div>
            );
          }

          const cellEntries = entriesForSlot(activeDay, col.start, col.end);

          // Lightweight compact Free Period Card
          if (cellEntries.length === 0) {
            return (
              <div
                key={idx}
                className="rounded-xl border border-dashed border-line/75 bg-paper/45 px-3 py-2 text-xs"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-xs text-ink/80">P{col.periodNumber}</span>
                    <span className="text-[11px] text-inkmuted italic">Free</span>
                  </div>
                  <span className="font-mono text-[10px] text-inkmuted">
                    {formatTimeRange12(col.start, col.end)}
                  </span>
                </div>
              </div>
            );
          }

          // Single-level compact period card with optimized density
          return (
            <div key={idx} className="space-y-1.5">
              {cellEntries.map((e) => {
                const subject = subjects.find((s) => s.id === e.subject_id);
                const teacher = teachers.find((t) => t.id === e.teacher_id);
                const batch = batches.find((b) => b.id === e.lab_batch_id);
                const subjectDisplay = subject ? (subject.code || subject.name) : (e.label || "—");

                return (
                  <div
                    key={e.id}
                    className="glass-card rounded-xl px-3.5 py-2.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="shrink-0 rounded-md bg-paper/80 px-1.5 py-0.5 font-mono font-bold text-[11px] text-ink">P{col.periodNumber}</span>
                        <span className="truncate font-bold text-xs text-ink tracking-tight">
                          {subjectDisplay}
                          {batch ? (
                            <span className="text-[11px] text-copper-dark font-normal"> · {batch.name}</span>
                          ) : null}
                        </span>
                      </div>
                      <span className="font-mono text-[10px] text-inkmuted font-medium shrink-0">
                        {formatTimeRange12(col.start, col.end)}
                      </span>
                    </div>

                    <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-inkmuted">
                      <div className="truncate">
                        {teacher ? (teacher.full_name || teacher.email) : "—"}
                      </div>
                      {e.room && (
                        <div className="shrink-0 rounded border border-copper/25 bg-copper-light/60 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-copper-dark">
                          {e.room}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
