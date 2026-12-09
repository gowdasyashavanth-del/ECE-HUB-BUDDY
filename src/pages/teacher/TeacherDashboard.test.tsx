import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const { mockUseAuth, mockFrom } = vi.hoisted(() => ({
  mockUseAuth: vi.fn(),
  mockFrom: vi.fn(),
}));

vi.mock("../../contexts/AuthContext", () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock("../../lib/supabaseClient", () => ({
  supabase: {
    from: mockFrom,
  },
}));

import { TeacherDashboard } from "./TeacherDashboard";

function makeChain(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {};
  const methods = ["select", "eq", "in", "order", "limit"];
  for (const m of methods) {
    chain[m] = vi.fn(() => chain);
  }
  chain.then = (resolve: (v: unknown) => void) => Promise.resolve(result).then(resolve);
  return chain;
}

describe("TeacherDashboard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue({
      profile: { id: "teacher-1", email: "t@example.edu", full_name: "Dr. Meera", role: "teacher" },
    });
  });

  it("renders error state when assignments query fails", async () => {
    mockFrom.mockImplementation(() => makeChain({ data: null, error: { message: "DB error" } }));

    render(
      <MemoryRouter>
        <TeacherDashboard />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Try again/i })).toBeTruthy();
    });
  });

  it("renders empty state when teacher has no assignments", async () => {
    mockFrom.mockImplementation(() => makeChain({ data: [], error: null }));

    render(
      <MemoryRouter>
        <TeacherDashboard />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/No subjects assigned yet/i)).toBeTruthy();
    });
    expect(screen.getByText(/Welcome, Dr\. Meera/i)).toBeTruthy();
  });

  it("renders class teacher section, today's classes, announcements, and assigned subjects", async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === "teacher_assignments") {
        return makeChain({
          data: [
            {
              id: "ta-1",
              section_id: "sec-1",
              subjects: { name: "Signals & Systems", code: "EC301" },
              sections: {
                name: "A",
                academic_years: { name: "2026-27" },
                semesters: { number: 3, programs: { name: "ECE", regulations: { name: "R22" } } },
              },
            },
          ],
          error: null,
        });
      }
      if (table === "class_teacher_assignments") {
        return makeChain({
          data: [
            {
              section_id: "sec-1",
              sections: { name: "A", semesters: { number: 3, programs: { name: "ECE" } } },
            },
          ],
          error: null,
        });
      }
      if (table === "timetable_entries") {
        return makeChain({
          data: [
            {
              id: "tt-1",
              section_id: "sec-1",
              day_of_week: 1,
              start_time: "09:00:00",
              end_time: "10:00:00",
              subject_id: "sub-1",
              teacher_id: "teacher-1",
              room: "LH-204",
              block_type: "class",
              label: null,
            },
          ],
          error: null,
        });
      }
      if (table === "subjects") {
        return makeChain({ data: [{ id: "sub-1", name: "Signals & Systems" }], error: null });
      }
      if (table === "sections") {
        return makeChain({ data: [{ id: "sec-1", name: "A" }], error: null });
      }
      if (table === "announcements") {
        return makeChain({
          data: [{ id: "ann-1", title: "Midterm Dates", created_at: "2026-10-01T10:00:00Z" }],
          error: null,
        });
      }
      return makeChain({ data: [], error: null });
    });

    render(
      <MemoryRouter>
        <TeacherDashboard />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Class Teacher")).toBeTruthy();
      expect(screen.getByText("Midterm Dates")).toBeTruthy();
    });
    expect(screen.getAllByText("Signals & Systems").length).toBeGreaterThan(0);
    expect(screen.getByRole("link", { name: /CR1 \/ CR2/i })).toBeTruthy();
  });
});
