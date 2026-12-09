import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const { mockFrom, mockRpc } = vi.hoisted(() => ({
  mockFrom: vi.fn(),
  mockRpc: vi.fn(),
}));

vi.mock("../../lib/supabaseClient", () => ({
  supabase: {
    from: mockFrom,
    rpc: mockRpc,
  },
}));

import { StudentAssignmentsPage } from "./StudentAssignmentsPage";

function makeChain(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {};
  const methods = ["select", "eq", "order", "update"];
  for (const m of methods) {
    chain[m] = vi.fn(() => chain);
  }
  chain.then = (resolve: (v: unknown) => void) => Promise.resolve(result).then(resolve);
  return chain;
}

describe("StudentAssignmentsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRpc.mockResolvedValue({ error: null });
  });

  it("renders empty state when no students exist", async () => {
    mockFrom.mockImplementation(() => makeChain({ data: [], error: null }));

    render(
      <MemoryRouter>
        <StudentAssignmentsPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/No students yet/i)).toBeTruthy();
    });
  });

  it("renders student selector and assignment form when student is selected", async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === "users") {
        return makeChain({ data: [{ id: "s-1", full_name: "Asha Rao", email: "asha@example.edu" }], error: null });
      }
      if (table === "academic_years") {
        return makeChain({ data: [{ id: "ay-1", name: "2026-27" }], error: null });
      }
      return makeChain({ data: [], error: null });
    });

    render(
      <MemoryRouter>
        <StudentAssignmentsPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Asha Rao")).toBeTruthy();
    });

    fireEvent.change(screen.getByRole("combobox"), { target: { value: "s-1" } });

    await waitFor(() => {
      expect(screen.getByText("Current assignment")).toBeTruthy();
    });
    expect(screen.getByRole("button", { name: "Assign" })).toBeTruthy();
  });
});
