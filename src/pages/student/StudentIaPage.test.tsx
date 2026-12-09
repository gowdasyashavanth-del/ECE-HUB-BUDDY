import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";

const h = vi.hoisted(() => ({
  profile: { id: "student-1", email: "student@example.edu" },
  assessments: [] as Array<{ id: string; subject_id: string; ia_number: number; max_marks: number }>,
  marks: [] as Array<{ id: string; ia_assessment_id: string; marks_obtained: number }>,
}));

vi.mock("../../contexts/AuthContext", () => ({ useAuth: () => ({ profile: h.profile }) }));

vi.mock("../../lib/supabaseClient", () => {
  function makeQuery(table: string) {
    const chain: Record<string, any> = {
      select: () => chain,
      eq: () => chain,
      in: () => chain,
      maybeSingle: () => {
        if (table === "student_assignments") return Promise.resolve({ data: { semester_id: "sem-3" }, error: null });
        return Promise.resolve({ data: null, error: null });
      },
      then: (resolve: (v: { data: any; error: null }) => void) => {
        if (table === "subjects") return Promise.resolve({ data: [{ id: "sub-1", name: "Python Programming", code: "26BENGCC3L" }], error: null }).then(resolve);
        if (table === "ia_assessments") return Promise.resolve({ data: h.assessments, error: null }).then(resolve);
        if (table === "ia_marks") return Promise.resolve({ data: h.marks, error: null }).then(resolve);
        return Promise.resolve({ data: [], error: null }).then(resolve);
      },
    };
    return chain;
  }

  return { supabase: { from: (table: string) => makeQuery(table) } };
});

import { StudentIaPage } from "./StudentIaPage";

describe("StudentIaPage", () => {
  it("renders empty state when no IA assessments are configured", async () => {
    h.assessments = [];
    h.marks = [];
    render(<StudentIaPage />);

    await waitFor(() => {
      expect(screen.getByText("No IA assessments configured yet.")).toBeTruthy();
    });
  });

  it("renders raw marks, Not entered yet, and Not configured accurately", async () => {
    h.assessments = [
      { id: "ia-1", subject_id: "sub-1", ia_number: 1, max_marks: 30 },
      { id: "ia-2", subject_id: "sub-1", ia_number: 2, max_marks: 30 },
    ];
    h.marks = [{ id: "m-1", ia_assessment_id: "ia-1", marks_obtained: 25 }];
    render(<StudentIaPage />);

    await waitFor(() => {
      expect(screen.getByText("Python Programming")).toBeTruthy();
    });

    expect(screen.getByText("25 / 30")).toBeTruthy();
    expect(screen.getByText("Not entered yet")).toBeTruthy();
    expect(screen.getByText("Not configured")).toBeTruthy();
  });
});
