import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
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

import { StudentPerformancePage } from "./StudentPerformancePage";

function makeChain(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {};
  const methods = ["select", "eq", "in", "order"];
  for (const m of methods) {
    chain[m] = vi.fn(() => chain);
  }
  chain.then = (resolve: (v: unknown) => void) => Promise.resolve(result).then(resolve);
  return chain;
}

describe("StudentPerformancePage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue({
      profile: { id: "teacher-1", email: "t@example.edu", role: "teacher" },
    });
  });

  it("renders empty state when teacher has no subject assignments", async () => {
    mockFrom.mockImplementation(() => makeChain({ data: [], error: null }));

    render(
      <MemoryRouter>
        <StudentPerformancePage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/No subjects assigned yet/i)).toBeTruthy();
    });
  });

  it("renders student scores, content progress, export buttons, and expandable test details", async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === "teacher_assignments") {
        return makeChain({
          data: [
            {
              id: "ta-1",
              subject_id: "sub-1",
              section_id: "sec-1",
              subjects: { name: "Control Systems" },
              sections: { name: "A", semesters: { number: 5, programs: { name: "ECE" } } },
            },
          ],
          error: null,
        });
      }
      if (table === "student_assignments") {
        return makeChain({
          data: [
            {
              student_id: "stu-1",
              users: { id: "stu-1", full_name: "Kavya S", email: "k@example.edu" },
            },
          ],
          error: null,
        });
      }
      if (table === "units") {
        return makeChain({ data: [{ id: "u-1" }], error: null });
      }
      if (table === "topics") {
        return makeChain({ data: [{ id: "t-1" }, { id: "t-2" }], error: null });
      }
      if (table === "progress") {
        return makeChain({
          data: [{ student_id: "stu-1", topic_id: "t-1", percent_done: 100 }],
          error: null,
        });
      }
      if (table === "results") {
        return makeChain({
          data: [
            {
              student_id: "stu-1",
              score: 9,
              total: 10,
              created_at: "2026-10-05T10:00:00Z",
              tests: { title: "Bode Plot Quiz", subject_id: "sub-1" },
            },
          ],
          error: null,
        });
      }
      return makeChain({ data: [], error: null });
    });

    render(
      <MemoryRouter>
        <StudentPerformancePage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Kavya S")).toBeTruthy();
    });

    expect(screen.getByText("90%")).toBeTruthy();
    expect(screen.getByText("50%")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Export CSV" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Export PDF" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Details" }));
    expect(screen.getByText("Bode Plot Quiz")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Hide" })).toBeTruthy();
  });
});
