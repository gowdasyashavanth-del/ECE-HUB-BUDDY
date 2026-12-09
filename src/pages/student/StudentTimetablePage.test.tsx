import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const h = vi.hoisted(() => ({
  profile: {
    id: "student-1",
    email: "student@example.edu",
    full_name: "Student One",
    role: "student" as const,
  },
  entries: [
    {
      id: "e-mon",
      day_of_week: 1,
      start_time: "09:00:00",
      end_time: "09:55:00",
      subject_id: "sub-1",
      teacher_id: "t-1",
      room: "TB-EC-201",
      lab_batch_id: null,
      block_type: "class",
      label: null,
    },
    {
      id: "e-tue",
      day_of_week: 2,
      start_time: "09:00:00",
      end_time: "09:55:00",
      subject_id: "sub-2",
      teacher_id: "t-1",
      room: "TB-EC-203",
      lab_batch_id: null,
      block_type: "class",
      label: null,
    },
  ],
}));

vi.mock("../../contexts/AuthContext", () => ({ useAuth: () => ({ profile: h.profile }) }));

vi.mock("../../lib/supabaseClient", () => {
  function makeQuery(table: string) {
    const chain: Record<string, any> = {
      select: () => chain,
      eq: () => chain,
      maybeSingle: () => {
        if (table === "student_assignments") {
          return Promise.resolve({ data: { section_id: "sec-1", sections: { name: "C" } }, error: null });
        }
        return Promise.resolve({ data: null, error: null });
      },
      then: (resolve: (v: { data: any; error: null }) => void) => {
        if (table === "timetable_entries") return Promise.resolve({ data: h.entries, error: null }).then(resolve);
        if (table === "subjects") {
          return Promise.resolve({
            data: [
              { id: "sub-1", name: "Analog Circuits", code: "26BECECC3B" },
              { id: "sub-2", name: "Digital Design", code: "26BECECC3C" },
            ],
            error: null,
          }).then(resolve);
        }
        if (table === "users") {
          return Promise.resolve({ data: [{ id: "t-1", full_name: "Nethravathi H M", email: "t@example.edu" }], error: null }).then(resolve);
        }
        return Promise.resolve({ data: [], error: null }).then(resolve);
      },
    };
    return chain;
  }

  return { supabase: { from: (table: string) => makeQuery(table) } };
});

import { StudentTimetablePage } from "./StudentTimetablePage";

describe("StudentTimetablePage", () => {
  it("supports mobile day switching and uses theme-token styling without dark: classes", async () => {
    const { container } = render(<StudentTimetablePage />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { level: 1, name: "My Timetable" })).toBeTruthy();
    });

    // Verify no Tailwind dark: classes remain on break strips or table cells
    expect(container.innerHTML).not.toContain("dark:");

    // Mobile day tabs: Monday active initially, Tuesday switches day
    const monTab = screen.getByRole("tab", { name: "Monday" });
    const tueTab = screen.getByRole("tab", { name: "Tuesday" });
    expect(monTab.getAttribute("aria-selected")).toBe("true");
    expect(tueTab.getAttribute("aria-selected")).toBe("false");

    fireEvent.click(tueTab);
    expect(tueTab.getAttribute("aria-selected")).toBe("true");
    expect(monTab.getAttribute("aria-selected")).toBe("false");
    expect(screen.getAllByText("26BECECC3C").length).toBeGreaterThan(0);
  });
});
