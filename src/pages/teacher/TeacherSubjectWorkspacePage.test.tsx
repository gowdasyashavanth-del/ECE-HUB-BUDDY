import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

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

import { TeacherSubjectWorkspacePage } from "./TeacherSubjectWorkspacePage";

function makeChain(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {};
  const methods = ["select", "eq"];
  for (const m of methods) {
    chain[m] = vi.fn(() => chain);
  }
  chain.maybeSingle = vi.fn(() => Promise.resolve(result));
  return chain;
}

function renderWithRoute(assignmentId: string) {
  return render(
    <MemoryRouter initialEntries={[`/teacher/assignments/${assignmentId}`]}>
      <Routes>
        <Route path="/teacher/assignments/:assignmentId" element={<TeacherSubjectWorkspacePage />} />
      </Routes>
    </MemoryRouter>
  );
}

describe("TeacherSubjectWorkspacePage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue({
      profile: { id: "teacher-1", email: "t@example.edu", role: "teacher" },
    });
  });

  it("renders loading state initially", () => {
    mockFrom.mockImplementation(() => ({
      select: () => ({
        eq: () => ({
          eq: () => ({
            maybeSingle: () => new Promise(() => {}),
          }),
        }),
      }),
    }));

    renderWithRoute("assign-1");
    expect(screen.getByText(/Opening your assigned subject/i)).toBeTruthy();
  });

  it("renders access-denied error state when assignment is missing or unauthorized", async () => {
    mockFrom.mockImplementation(() => makeChain({ data: null, error: null }));

    renderWithRoute("missing-id");

    await waitFor(() => {
      expect(
        screen.getByText(/This assignment does not exist or is not assigned to your teacher account/i)
      ).toBeTruthy();
    });
    expect(screen.getByRole("link", { name: /Back to Teacher Dashboard/i })).toBeTruthy();
  });

  it("renders assignment metadata and subject-scoped workspace links", async () => {
    mockFrom.mockImplementation(() =>
      makeChain({
        data: {
          id: "assign-1",
          subject_id: "sub-1",
          subjects: { id: "sub-1", name: "Digital Signal Processing", code: "EC501" },
          sections: {
            id: "sec-1",
            name: "A",
            academic_years: { id: "ay-1", name: "2026-27" },
            semesters: {
              id: "sem-1",
              number: 5,
              programs: {
                id: "prog-1",
                name: "B.E. ECE",
                regulations: { id: "reg-1", name: "R22" },
              },
            },
          },
        },
        error: null,
      })
    );

    renderWithRoute("assign-1");

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Digital Signal Processing" })).toBeTruthy();
    });

    expect(screen.getByText("2026-27")).toBeTruthy();
    expect(screen.getByText("R22")).toBeTruthy();
    expect(screen.getByText("B.E. ECE")).toBeTruthy();
    expect(screen.getByText("Semester 5")).toBeTruthy();
    expect(screen.getByText("Section A")).toBeTruthy();

    const contentLink = screen.getByRole("link", { name: /Content/i });
    expect(contentLink.getAttribute("href")).toBe("/teacher/content?subjectId=sub-1");
    expect(screen.getByRole("link", { name: /Formulas/i }).getAttribute("href")).toBe(
      "/teacher/formulas?subjectId=sub-1"
    );
    expect(screen.getByRole("link", { name: /Tests/i }).getAttribute("href")).toBe(
      "/teacher/tests?subjectId=sub-1"
    );
  });
});
