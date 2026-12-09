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

import { TeacherTimetablePage } from "./TeacherTimetablePage";

function makeChain(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {};
  const methods = ["select", "eq", "in", "order"];
  for (const m of methods) {
    chain[m] = vi.fn(() => chain);
  }
  chain.then = (resolve: (v: unknown) => void) => Promise.resolve(result).then(resolve);
  return chain;
}

describe("TeacherTimetablePage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue({
      profile: { id: "teacher-1", email: "t@example.edu", role: "teacher" },
    });
  });

  it("renders empty state when teacher has no assigned sections", async () => {
    mockFrom.mockImplementation(() => makeChain({ data: [], error: null }));

    render(
      <MemoryRouter>
        <TeacherTimetablePage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/No timetable entries are assigned to you yet/i)).toBeTruthy();
    });
  });

  it("renders desktop grid and mobile day switcher without dark: classes", async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === "teacher_assignments") {
        return makeChain({
          data: [{ section_id: "sec-1", sections: { id: "sec-1", name: "A" } }],
          error: null,
        });
      }
      if (table === "class_teacher_assignments") {
        return makeChain({ data: [], error: null });
      }
      if (table === "timetable_entries") {
        return makeChain({
          data: [
            {
              id: "e-1",
              section_id: "sec-1",
              day_of_week: 1,
              start_time: "09:00:00",
              end_time: "09:50:00",
              subject_id: "sub-1",
              teacher_id: "teacher-1",
              room: "B-101",
              block_type: "class",
              label: null,
              lab_batch_id: null,
            },
          ],
          error: null,
        });
      }
      if (table === "subjects") {
        return makeChain({ data: [{ id: "sub-1", name: "Control Systems", code: "EC304" }], error: null });
      }
      if (table === "users") {
        return makeChain({ data: [{ id: "teacher-1", full_name: "Prof. Rao", email: "t@example.edu" }], error: null });
      }
      if (table === "lab_batches") {
        return makeChain({ data: [], error: null });
      }
      return makeChain({ data: [], error: null });
    });

    const { container } = render(
      <MemoryRouter>
        <TeacherTimetablePage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Section A")).toBeTruthy();
    });

    expect(container.innerHTML).not.toContain("dark:");
    fireEvent.click(screen.getByRole("button", { name: "Tuesday" }));
    expect(screen.getByRole("button", { name: "Tuesday" }).className).toContain("bg-copper");
  });
});
