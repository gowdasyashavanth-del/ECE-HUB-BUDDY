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

import { AdminAttendancePage } from "./AdminAttendancePage";

function makeChain(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {};
  const methods = ["select", "eq", "order", "update"];
  for (const m of methods) {
    chain[m] = vi.fn(() => chain);
  }
  chain.then = (resolve: (v: unknown) => void) => Promise.resolve(result).then(resolve);
  return chain;
}

describe("AdminAttendancePage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders attendance records, summary stats, and switches to Correction Audit tab", async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === "users") {
        return makeChain({
          data: [{ id: "s-1", full_name: "Asha Rao", email: "asha@example.edu", role: "student", usn: "1BG23EC001" }],
          error: null,
        });
      }
      if (table === "sections") {
        return makeChain({ data: [{ id: "sec-1", name: "A", semester_id: "sem-1", academic_year_id: "ay-1" }], error: null });
      }
      if (table === "subjects") {
        return makeChain({ data: [{ id: "sub-1", name: "DSP", semester_id: "sem-1" }], error: null });
      }
      if (table === "attendance_records") {
        return makeChain({
          data: [
            {
              id: "att-1",
              student_id: "s-1",
              section_id: "sec-1",
              subject_id: "sub-1",
              attendance_date: "2026-10-05",
              status: "present",
              recorded_by: "t-1",
              updated_by: null,
            },
          ],
          error: null,
        });
      }
      return makeChain({ data: [], error: null });
    });

    render(
      <MemoryRouter>
        <AdminAttendancePage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Asha Rao")).toBeTruthy();
    });
    expect(screen.getByRole("button", { name: "Correct" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Correction Audit" }));
    expect(screen.getByText(/No correction history found/i)).toBeTruthy();
  });
});
