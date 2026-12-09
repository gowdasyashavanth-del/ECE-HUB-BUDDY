import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const { mockFrom } = vi.hoisted(() => ({
  mockFrom: vi.fn(),
}));

vi.mock("../../lib/supabaseClient", () => ({
  supabase: {
    from: mockFrom,
  },
}));

import { TeacherAssignmentsPage } from "./TeacherAssignmentsPage";

function makeChain(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {};
  const methods = ["select", "eq", "order", "insert", "update", "delete"];
  for (const m of methods) {
    chain[m] = vi.fn(() => chain);
  }
  chain.then = (resolve: (v: unknown) => void) => Promise.resolve(result).then(resolve);
  return chain;
}

describe("TeacherAssignmentsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders empty state when no teachers exist", async () => {
    mockFrom.mockImplementation(() => makeChain({ data: [], error: null }));

    render(
      <MemoryRouter>
        <TeacherAssignmentsPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/No teachers yet/i)).toBeTruthy();
    });
  });

  it("renders populated teacher assignments with Change teacher and Remove actions", async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === "users") {
        return makeChain({ data: [{ id: "t-1", full_name: "Prof. Rao", email: "rao@example.edu" }], error: null });
      }
      if (table === "academic_years") {
        return makeChain({ data: [{ id: "ay-1", name: "2026-27", is_current: true }], error: null });
      }
      if (table === "regulations") {
        return makeChain({ data: [{ id: "r-1", name: "R22", academic_year_id: "ay-1" }], error: null });
      }
      if (table === "programs") {
        return makeChain({ data: [{ id: "p-1", name: "ECE", regulation_id: "r-1" }], error: null });
      }
      if (table === "semesters") {
        return makeChain({ data: [{ id: "sem-1", number: 3, program_id: "p-1" }], error: null });
      }
      if (table === "sections") {
        return makeChain({ data: [{ id: "sec-1", name: "A", semester_id: "sem-1", academic_year_id: "ay-1" }], error: null });
      }
      if (table === "subjects") {
        return makeChain({ data: [{ id: "sub-1", name: "DSP", code: "EC301", semester_id: "sem-1" }], error: null });
      }
      if (table === "teacher_assignments") {
        return makeChain({ data: [{ id: "ta-1", teacher_id: "t-1", section_id: "sec-1", subject_id: "sub-1" }], error: null });
      }
      return makeChain({ data: [], error: null });
    });

    render(
      <MemoryRouter>
        <TeacherAssignmentsPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("All current assignments")).toBeTruthy();
    });
    expect(screen.getAllByRole("button", { name: "Change teacher" }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: "Remove" }).length).toBeGreaterThan(0);
  });
});
