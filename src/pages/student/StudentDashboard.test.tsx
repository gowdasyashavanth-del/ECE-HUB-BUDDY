import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const h = vi.hoisted(() => ({
  profile: {
    id: "student-1",
    email: "student@example.edu",
    full_name: "yashavanth gowda S",
    role: "student" as const,
    avatar_url: null,
    xp: 10,
    streak: 1,
    usn: "A1U25BEEC131",
    phone: null,
    created_at: "2026-01-01T00:00:00Z",
  },
  attendanceRows: [{ status: "present" }] as Array<{ status: "present" | "absent" | "late" | "excused" }>,
}));

vi.mock("../../contexts/AuthContext", () => ({
  useAuth: () => ({ profile: h.profile }),
}));

vi.mock("../../lib/supabaseClient", () => {
  function makeQuery(table: string) {
    const chain: Record<string, any> = {
      select: () => chain,
      eq: () => chain,
      in: () => chain,
      order: () => chain,
      limit: () => chain,
      maybeSingle: () => Promise.resolve({ data: null, error: null }),
      then: (resolve: (v: { data: any; error: null }) => void) => {
        if (table === "attendance_records") {
          return Promise.resolve({ data: h.attendanceRows, error: null }).then(resolve);
        }
        return Promise.resolve({ data: [], error: null }).then(resolve);
      },
    };
    return chain;
  }

  return {
    supabase: {
      from: (table: string) => makeQuery(table),
      rpc: () => Promise.resolve({ data: [], error: null }),
    },
  };
});

import { StudentDashboard } from "./StudentDashboard";

describe("StudentDashboard — Greeting & Singular/Plural KPI formatting", () => {
  it("renders full long student name with break-words (no truncation) and singular 1 day / 1 session logged", async () => {
    h.profile = { ...h.profile, full_name: "yashavanth gowda S", streak: 1 };
    h.attendanceRows = [{ status: "present" }];

    render(
      <MemoryRouter>
        <StudentDashboard />
      </MemoryRouter>
    );

    const heading = screen.getByRole("heading", { level: 1, name: "Welcome, yashavanth gowda S" });
    expect(heading.className).toContain("break-words");
    expect(heading.className).not.toContain("truncate");

    expect(screen.getByText("1 day")).toBeTruthy();
    await waitFor(() => {
      expect(screen.getByText("1 session logged")).toBeTruthy();
    });
  });

  it("renders plural days and sessions logged when counts are greater than 1", async () => {
    h.profile = { ...h.profile, full_name: "Student With A Very Long Academic Name", streak: 5 };
    h.attendanceRows = [{ status: "present" }, { status: "absent" }];

    render(
      <MemoryRouter>
        <StudentDashboard />
      </MemoryRouter>
    );

    expect(screen.getByRole("heading", { level: 1, name: "Welcome, Student With A Very Long Academic Name" })).toBeTruthy();
    expect(screen.getByText("5 days")).toBeTruthy();
    await waitFor(() => {
      expect(screen.getByText("2 sessions logged")).toBeTruthy();
    });
  });
});
