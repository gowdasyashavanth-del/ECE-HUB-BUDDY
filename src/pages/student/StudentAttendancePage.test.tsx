import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";

const h = vi.hoisted(() => ({
  profile: { id: "student-1", email: "student@example.edu" },
  records: [] as Array<{ id: string; subject_id: string; attendance_date: string; status: "present" | "absent" | "late" | "excused" }>,
}));

vi.mock("../../contexts/AuthContext", () => ({ useAuth: () => ({ profile: h.profile }) }));

vi.mock("../../lib/supabaseClient", () => {
  function makeQuery(table: string) {
    const chain: Record<string, any> = {
      select: () => chain,
      eq: () => chain,
      order: () => chain,
      then: (resolve: (v: { data: any; error: null }) => void) => {
        if (table === "attendance_records") return Promise.resolve({ data: h.records, error: null }).then(resolve);
        if (table === "subjects") return Promise.resolve({ data: [{ id: "sub-1", name: "Control Systems", code: "26BECEIC3E" }], error: null }).then(resolve);
        return Promise.resolve({ data: [], error: null }).then(resolve);
      },
    };
    return chain;
  }

  return { supabase: { from: (table: string) => makeQuery(table) } };
});

import { StudentAttendancePage } from "./StudentAttendancePage";

describe("StudentAttendancePage", () => {
  it("renders empty state when no attendance records exist", async () => {
    h.records = [];
    render(<StudentAttendancePage />);

    await waitFor(() => {
      expect(screen.getByText("No attendance records found.")).toBeTruthy();
    });
  });

  it("renders overall %, all four status counts, subject breakdown, and history when populated", async () => {
    h.records = [
      { id: "1", subject_id: "sub-1", attendance_date: "2026-12-01", status: "present" },
      { id: "2", subject_id: "sub-1", attendance_date: "2026-12-02", status: "absent" },
      { id: "3", subject_id: "sub-1", attendance_date: "2026-12-03", status: "late" },
      { id: "4", subject_id: "sub-1", attendance_date: "2026-12-04", status: "excused" },
    ];
    render(<StudentAttendancePage />);

    await waitFor(() => {
      expect(screen.getByText("Overall Attendance")).toBeTruthy();
    });

    // 1 present out of 4 recorded sessions = 25%
    expect(screen.getAllByText("25%").length).toBeGreaterThan(0);
    expect(screen.getByText("4 recorded sessions")).toBeTruthy();
    expect(screen.getAllByText("Control Systems").length).toBeGreaterThan(0);
    expect(screen.getByText("present")).toBeTruthy();
    expect(screen.getByText("absent")).toBeTruthy();
    expect(screen.getByText("late")).toBeTruthy();
    expect(screen.getByText("excused")).toBeTruthy();
  });
});
