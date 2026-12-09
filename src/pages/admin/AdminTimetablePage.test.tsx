import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const { mockFrom } = vi.hoisted(() => ({
  mockFrom: vi.fn(),
}));

vi.mock("../../lib/supabaseClient", () => ({
  supabase: {
    from: mockFrom,
  },
}));

import { AdminTimetablePage } from "./AdminTimetablePage";

function makeChain(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {};
  const methods = ["select", "eq", "order", "insert", "update", "delete"];
  for (const m of methods) {
    chain[m] = vi.fn(() => chain);
  }
  chain.then = (resolve: (v: unknown) => void) => Promise.resolve(result).then(resolve);
  return chain;
}

describe("AdminTimetablePage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders section prompt initially and grid without dark: classes once section is chosen", async () => {
    mockFrom.mockImplementation((table: string) => {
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
        return makeChain({ data: [{ id: "sub-1", name: "Signals", code: "EC301", semester_id: "sem-1" }], error: null });
      }
      if (table === "users") {
        return makeChain({ data: [{ id: "t-1", full_name: "Prof. Rao", email: "r@example.edu" }], error: null });
      }
      if (table === "timetable_entries") {
        return makeChain({
          data: [
            {
              id: "tt-1",
              section_id: "sec-1",
              day_of_week: 1,
              start_time: "09:00:00",
              end_time: "09:50:00",
              subject_id: "sub-1",
              teacher_id: "t-1",
              room: "LH-101",
              block_type: "class",
              label: null,
              lab_batch_id: null,
            },
          ],
          error: null,
        });
      }
      return makeChain({ data: [], error: null });
    });

    const { container } = render(
      <MemoryRouter>
        <AdminTimetablePage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Select a section")).toBeTruthy();
    });

    const selects = screen.getAllByRole("combobox");
    fireEvent.change(selects[0], { target: { value: "ay-1" } });
    fireEvent.change(selects[1], { target: { value: "r-1" } });
    fireEvent.change(selects[2], { target: { value: "p-1" } });
    fireEvent.change(selects[3], { target: { value: "sem-1" } });
    fireEvent.change(selects[4], { target: { value: "sec-1" } });

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /\+ Add entry/i })).toBeTruthy();
    });
    expect(container.innerHTML).not.toContain("dark:");
  });
});
