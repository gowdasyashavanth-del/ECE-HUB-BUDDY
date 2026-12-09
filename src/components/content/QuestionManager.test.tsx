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

import { QuestionManager } from "./QuestionManager";

function makeChain(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {};
  const methods = ["select", "eq", "in", "order", "insert", "update", "delete"];
  for (const m of methods) {
    chain[m] = vi.fn(() => chain);
  }
  chain.single = vi.fn(() => Promise.resolve(result));
  chain.then = (resolve: (v: unknown) => void) => Promise.resolve(result).then(resolve);
  return chain;
}

describe("QuestionManager", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  function setupTables(empty = false) {
    mockFrom.mockImplementation((table: string) => {
      if (table === "teacher_assignments") {
        return makeChain({
          data: empty ? [] : [{ subject_id: "sub-1", subjects: { id: "sub-1", name: "Signals" } }],
          error: null,
        });
      }
      if (table === "subjects") {
        return makeChain({ data: empty ? [] : [{ id: "sub-1", name: "Signals" }], error: null });
      }
      if (table === "units") {
        return makeChain({ data: [{ id: "u-1", name: "Unit 1", subject_id: "sub-1" }], error: null });
      }
      if (table === "topics") {
        return makeChain({ data: [{ id: "t-1", name: "Sampling", unit_id: "u-1" }], error: null });
      }
      if (table === "questions") {
        return makeChain({
          data: empty
            ? []
            : [
                {
                  id: "q-1",
                  topic_id: "t-1",
                  question_text: "What is the Nyquist rate?",
                  options: { A: "f_m", B: "2 f_m", C: "3 f_m", D: "4 f_m" },
                  correct_answer: "B",
                  explanation: "Twice the highest frequency.",
                  difficulty: "Easy",
                },
              ],
          error: null,
        });
      }
      return makeChain({ data: [], error: null });
    });
  }

  it("renders teacher questions with Edit only (no Delete) and opens New Question form", async () => {
    mockUseAuth.mockReturnValue({
      profile: { id: "teacher-1", email: "t@example.edu", role: "teacher" },
    });
    setupTables(false);

    render(
      <MemoryRouter>
        <QuestionManager />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("What is the Nyquist rate?")).toBeTruthy();
    });
    expect(screen.getByText(/Correct: B/i)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Edit" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /\+ Add Question/i }));
    expect(screen.getByText("New Question")).toBeTruthy();
  });

  it("renders Delete button for super_admin", async () => {
    mockUseAuth.mockReturnValue({
      profile: { id: "admin-1", email: "a@example.edu", role: "super_admin" },
    });
    setupTables(false);

    render(
      <MemoryRouter>
        <QuestionManager />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("What is the Nyquist rate?")).toBeTruthy();
    });
    expect(screen.getByRole("button", { name: "Delete" })).toBeTruthy();
  });

  it("renders empty state when teacher has no assigned subjects", async () => {
    mockUseAuth.mockReturnValue({
      profile: { id: "teacher-1", email: "t@example.edu", role: "teacher" },
    });
    setupTables(true);

    render(
      <MemoryRouter>
        <QuestionManager />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/No subjects assigned to you yet/i)).toBeTruthy();
    });
  });
});
