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

import { AdminIaPage } from "./AdminIaPage";

function makeChain(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {};
  const methods = ["select", "eq", "order", "upsert", "update"];
  for (const m of methods) {
    chain[m] = vi.fn(() => chain);
  }
  chain.then = (resolve: (v: unknown) => void) => Promise.resolve(result).then(resolve);
  return chain;
}

describe("AdminIaPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders IA Configuration tab and switches to Marks tab", async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === "subjects") {
        return makeChain({ data: [{ id: "sub-1", name: "VLSI Design", code: "EC401", semester_id: "sem-1" }], error: null });
      }
      if (table === "ia_assessments") {
        return makeChain({ data: [{ id: "ia-1", subject_id: "sub-1", ia_number: 1, max_marks: 30 }], error: null });
      }
      return makeChain({ data: [], error: null });
    });

    render(
      <MemoryRouter>
        <AdminIaPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText(/VLSI Design/i).length).toBeGreaterThan(0);
    });
    expect(screen.getByText("Max: 30")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Marks" }));
    expect(screen.getByText(/No IA marks found/i)).toBeTruthy();
  });
});
