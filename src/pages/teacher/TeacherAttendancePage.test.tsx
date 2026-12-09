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

import { TeacherAttendancePage } from "./TeacherAttendancePage";

function makeChain(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {};
  const methods = ["select", "eq", "in", "order", "upsert"];
  for (const m of methods) {
    chain[m] = vi.fn(() => chain);
  }
  chain.then = (resolve: (v: unknown) => void) => Promise.resolve(result).then(resolve);
  return chain;
}

describe("TeacherAttendancePage", () => {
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
        <TeacherAttendancePage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/No sections assigned yet/i)).toBeTruthy();
    });
  });

  it("shows mode toggle for class teachers and allows marking attendance in subject mode", async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === "teacher_assignments") {
        return makeChain({
          data: [
            {
              id: "ta-1",
              section_id: "sec-1",
              subject_id: "sub-1",
              sections: { id: "sec-1", name: "A" },
              subjects: { id: "sub-1", name: "DSP" },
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
          data: [{ users: { id: "stu-1", full_name: "Ananya", email: "a@example.edu", usn: "1BG23EC001" } }],
          error: null,
        });
      }
      return makeChain({ data: [], error: null });
    });

    render(
      <MemoryRouter>
        <TeacherAttendancePage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /My Subject Attendance/i })).toBeTruthy();
      expect(screen.getByRole("button", { name: /My Class \(as Class Teacher\)/i })).toBeTruthy();
    });

    const selects = screen.getAllByRole("combobox");
    fireEvent.change(selects[0], { target: { value: "sec-1" } });
    fireEvent.change(selects[1], { target: { value: "sub-1" } });

    await waitFor(() => {
      expect(screen.getByText("Ananya")).toBeTruthy();
    });

    expect(screen.getByRole("button", { name: /Mark All Present/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Save Attendance/i })).toBeTruthy();
  });
});
