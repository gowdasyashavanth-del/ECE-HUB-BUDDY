import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const h = vi.hoisted(() => ({
  profile: { id: "student-1", email: "student@example.edu" },
  markCompleteCalledWith: null as string | null,
}));

vi.mock("../../contexts/AuthContext", () => ({ useAuth: () => ({ profile: h.profile }) }));

vi.mock("../../lib/supabaseClient", () => {
  function makeQuery(table: string) {
    const chain: Record<string, any> = {
      select: () => chain,
      eq: () => chain,
      in: () => chain,
      order: () => chain,
      maybeSingle: () => {
        if (table === "subjects") return Promise.resolve({ data: { name: "Control Systems", code: "26BECEIC3E", credits: 4 }, error: null });
        if (table === "student_assignments") return Promise.resolve({ data: { section_id: "sec-1" }, error: null });
        if (table === "teacher_assignments") return Promise.resolve({ data: { teacher_id: "t-1" }, error: null });
        return Promise.resolve({ data: null, error: null });
      },
      then: (resolve: (v: { data: any; error: null }) => void) => {
        if (table === "units") return Promise.resolve({ data: [{ id: "u-1", name: "Unit 1: Feedback", order_number: 1 }], error: null }).then(resolve);
        if (table === "topics") return Promise.resolve({ data: [{ id: "top-1", name: "Transfer Functions", unit_id: "u-1", order_number: 1 }], error: null }).then(resolve);
        if (table === "content") return Promise.resolve({ data: [{ id: "c-1", topic_id: "top-1", type: "notes", title: "Lecture 1 PDF", file_url: null, external_url: "https://example.com" }], error: null }).then(resolve);
        if (table === "progress") return Promise.resolve({ data: [{ topic_id: "top-1", percent_done: 50 }], error: null }).then(resolve);
        return Promise.resolve({ data: [], error: null }).then(resolve);
      },
    };
    return chain;
  }

  return {
    supabase: {
      from: (table: string) => makeQuery(table),
      rpc: (fn: string, args?: any) => {
        if (fn === "get_my_section_teachers") {
          return Promise.resolve({ data: [{ teacher_id: "t-1", full_name: "Mrs. Aruna B", email: "aruna@example.edu" }], error: null });
        }
        if (fn === "mark_content_complete") {
          h.markCompleteCalledWith = args?.p_content_id ?? null;
          return Promise.resolve({ data: null, error: null });
        }
        return Promise.resolve({ data: null, error: null });
      },
    },
  };
});

import { SubjectDetailPage } from "./SubjectDetailPage";

describe("SubjectDetailPage", () => {
  it("shows LoadingState without flashing a placeholder Subject heading, then renders metadata and content", async () => {
    render(
      <MemoryRouter initialEntries={["/student/subjects/sub-1"]}>
        <Routes>
          <Route path="/student/subjects/:subjectId" element={<SubjectDetailPage />} />
        </Routes>
      </MemoryRouter>
    );

    // During initial fetch, LoadingState is shown and placeholder "Subject" heading is not
    expect(screen.getByText("Loading subject…")).toBeTruthy();
    expect(screen.queryByRole("heading", { level: 1, name: "Subject" })).toBeNull();

    await waitFor(() => {
      expect(screen.getByRole("heading", { level: 1, name: "Control Systems" })).toBeTruthy();
    });

    expect(screen.getByText("Taught by Mrs. Aruna B")).toBeTruthy();
    expect(screen.getAllByText("50%").length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("tab", { name: "Units & Content" }));
    expect(screen.getByText("Unit 1: Feedback")).toBeTruthy();
    expect(screen.getByText("Transfer Functions")).toBeTruthy();
    expect(screen.getByText("50% complete")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Mark Complete" }));
    await waitFor(() => {
      expect(h.markCompleteCalledWith).toBe("c-1");
      expect(screen.getByText("✓ Completed")).toBeTruthy();
    });
  });
});
