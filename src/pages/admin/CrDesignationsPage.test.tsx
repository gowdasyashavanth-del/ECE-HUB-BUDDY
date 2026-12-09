import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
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

import { CrDesignationsPage } from "./CrDesignationsPage";

function makeChain(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {};
  const methods = ["select", "eq", "order"];
  for (const m of methods) {
    chain[m] = vi.fn(() => chain);
  }
  chain.then = (resolve: (v: unknown) => void) => Promise.resolve(result).then(resolve);
  return chain;
}

describe("CrDesignationsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRpc.mockResolvedValue({ error: null });
  });

  it("renders empty state when no sections exist", async () => {
    mockFrom.mockImplementation(() => makeChain({ data: [], error: null }));

    render(
      <MemoryRouter>
        <CrDesignationsPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/No sections yet/i)).toBeTruthy();
    });
  });

  it("renders CR1 and CR2 slots for section", async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === "sections") {
        return makeChain({
          data: [{ id: "sec-1", name: "A", semesters: { number: 3, programs: { name: "ECE" } } }],
          error: null,
        });
      }
      if (table === "cr_designations") {
        return makeChain({
          data: [{ id: "cr-1", section_id: "sec-1", student_id: "stu-1", designation: "CR1" }],
          error: null,
        });
      }
      if (table === "student_assignments") {
        return makeChain({
          data: [{ section_id: "sec-1", users: { id: "stu-1", full_name: "Aditi", email: "a@example.edu" } }],
          error: null,
        });
      }
      return makeChain({ data: [], error: null });
    });

    render(
      <MemoryRouter>
        <CrDesignationsPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Section A")).toBeTruthy();
      expect(screen.getByText("Aditi")).toBeTruthy();
    });
    expect(screen.getByRole("button", { name: "Replace" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "End" })).toBeTruthy();
  });
});
