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

import { TeacherIaPage } from "./TeacherIaPage";

function makeChain(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {};
  const methods = ["select", "eq", "in", "order", "upsert"];
  for (const m of methods) {
    chain[m] = vi.fn(() => chain);
  }
  chain.maybeSingle = vi.fn(() => Promise.resolve(result));
  chain.then = (resolve: (v: unknown) => void) => Promise.resolve(result).then(resolve);
  return chain;
}

describe("TeacherIaPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue({
      profile: { id: "teacher-1", email: "t@example.edu", role: "teacher" },
    });
  });

  it("renders empty state when teacher has no assignments", async () => {
    mockFrom.mockImplementation(() => makeChain({ data: [], error: null }));

    render(
      <MemoryRouter>
        <TeacherIaPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/No sections assigned yet/i)).toBeTruthy();
    });
  });

  it("renders IA selectors, Class Teacher mode toggle, and roster when assessment is configured", async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === "teacher_assignments") {
        return makeChain({
          data: [
            {
              id: "ta-1",
              section_id: "sec-1",
              subject_id: "sub-1",
              sections: { id: "sec-1", name: "A" },
              subjects: { id: "sub-1", name: "Microcontrollers" },
            },
          ],
          error: null,
        });
      }
      if (table === "class_teacher_assignments") {
        return makeChain({
          data: [{ section_id: "sec-1", sections: { id: "sec-1", name: "A" } }],
          error: null,
        });
      }
      if (table === "student_assignments") {
        return makeChain({
          data: [{ users: { id: "stu-1", full_name: "Rohan", email: "r@example.edu", usn: "1BG23EC002" } }],
          error: null,
        });
      }
      if (table === "ia_assessments") {
        return makeChain({ data: { id: "ia-1", max_marks: 30 }, error: null });
      }
      return makeChain({ data: [], error: null });
    });

    render(
      <MemoryRouter>
        <TeacherIaPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /My Subject IA/i })).toBeTruthy();
      expect(screen.getByRole("button", { name: /My Class \(as Class Teacher\)/i })).toBeTruthy();
    });

    const selects = screen.getAllByRole("combobox");
    fireEvent.change(selects[0], { target: { value: "sec-1" } });
    fireEvent.change(selects[1], { target: { value: "sub-1" } });

    await waitFor(() => {
      expect(screen.getByText("Rohan")).toBeTruthy();
    });
    expect(screen.getByText(/Maximum marks:/i)).toBeTruthy();
    expect(screen.getByRole("button", { name: /Save IA Marks/i })).toBeTruthy();
  });
});
