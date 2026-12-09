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

import { TestManager } from "./TestManager";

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

describe("TestManager", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  function setupTables(empty = false) {
    mockFrom.mockImplementation((table: string) => {
      if (table === "teacher_assignments") {
        return makeChain({
          data: empty ? [] : [{ subject_id: "sub-1", subjects: { id: "sub-1", name: "Digital Logic" } }],
          error: null,
        });
      }
      if (table === "subjects") {
        return makeChain({ data: empty ? [] : [{ id: "sub-1", name: "Digital Logic" }], error: null });
      }
      if (table === "tests") {
        return makeChain({
          data: empty
            ? []
            : [
                {
                  id: "test-1",
                  subject_id: "sub-1",
                  title: "Boolean Algebra Quiz",
                  question_ids: ["q-1", "q-2"],
                  duration_min: 20,
                  is_published: true,
                },
              ],
          error: null,
        });
      }
      return makeChain({ data: [], error: null });
    });
  }

  it("renders teacher tests with Edit only (no Delete) and opens New Test form", async () => {
    mockUseAuth.mockReturnValue({
      profile: { id: "teacher-1", email: "t@example.edu", role: "teacher" },
    });
    setupTables(false);

    render(
      <MemoryRouter>
        <TestManager />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Boolean Algebra Quiz")).toBeTruthy();
    });
    expect(screen.getByText("Published")).toBeTruthy();
    expect(screen.getByText("20 min")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Edit" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /\+ Add Test/i }));
    expect(screen.getByText("New Test")).toBeTruthy();
  });

  it("renders Delete button for super_admin", async () => {
    mockUseAuth.mockReturnValue({
      profile: { id: "admin-1", email: "a@example.edu", role: "super_admin" },
    });
    setupTables(false);

    render(
      <MemoryRouter>
        <TestManager />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Boolean Algebra Quiz")).toBeTruthy();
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
        <TestManager />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/No subjects assigned to you yet/i)).toBeTruthy();
    });
  });
});
