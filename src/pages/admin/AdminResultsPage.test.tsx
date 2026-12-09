import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const { mockFrom } = vi.hoisted(() => ({
  mockFrom: vi.fn(),
}));

vi.mock("../../lib/supabaseClient", () => ({
  supabase: {
    from: mockFrom,
  },
}));

import { AdminResultsPage } from "./AdminResultsPage";

function makeChain(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {};
  const methods = ["select", "eq", "order"];
  for (const m of methods) {
    chain[m] = vi.fn(() => chain);
  }
  chain.then = (resolve: (v: unknown) => void) => Promise.resolve(result).then(resolve);
  return chain;
}

describe("AdminResultsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders empty state when no results exist", async () => {
    mockFrom.mockImplementation(() => makeChain({ data: [], error: null }));

    render(
      <MemoryRouter>
        <AdminResultsPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/No results found/i)).toBeTruthy();
    });
  });

  it("renders populated results and CSV/PDF export buttons", async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === "users") {
        return makeChain({
          data: [{ id: "s-1", full_name: "Asha Rao", email: "asha@example.edu", usn: "1BG23EC001" }],
          error: null,
        });
      }
      if (table === "tests") {
        return makeChain({ data: [{ id: "t-1", title: "DSP Quiz 1", subject_id: "sub-1" }], error: null });
      }
      if (table === "subjects") {
        return makeChain({ data: [{ id: "sub-1", name: "DSP", semester_id: "sem-1" }], error: null });
      }
      if (table === "results") {
        return makeChain({
          data: [{ id: "res-1", student_id: "s-1", test_id: "t-1", score: 18, total: 20, created_at: "2026-10-05T10:00:00Z" }],
          error: null,
        });
      }
      return makeChain({ data: [], error: null });
    });

    render(
      <MemoryRouter>
        <AdminResultsPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Asha Rao")).toBeTruthy();
    });
    expect(screen.getByText("18/20")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Export CSV" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Export PDF" })).toBeTruthy();
  });
});
