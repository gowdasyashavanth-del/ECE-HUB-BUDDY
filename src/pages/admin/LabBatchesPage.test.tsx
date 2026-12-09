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

import { LabBatchesPage } from "./LabBatchesPage";

function makeChain(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {};
  const methods = ["select", "eq", "order", "insert", "update"];
  for (const m of methods) {
    chain[m] = vi.fn(() => chain);
  }
  chain.then = (resolve: (v: unknown) => void) => Promise.resolve(result).then(resolve);
  return chain;
}

describe("LabBatchesPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRpc.mockResolvedValue({ error: null });
  });

  it("renders empty state when no sections exist", async () => {
    mockFrom.mockImplementation(() => makeChain({ data: [], error: null }));

    render(
      <MemoryRouter>
        <LabBatchesPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/No sections yet/i)).toBeTruthy();
    });
  });

  it("renders section batches and student batch controls", async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === "sections") {
        return makeChain({
          data: [{ id: "sec-1", name: "A", semesters: { number: 3, programs: { name: "ECE" } } }],
          error: null,
        });
      }
      if (table === "lab_batches") {
        return makeChain({ data: [{ id: "b-1", section_id: "sec-1", name: "Batch A1" }], error: null });
      }
      if (table === "student_assignments") {
        return makeChain({
          data: [{ section_id: "sec-1", users: { id: "stu-1", full_name: "Rohan", email: "r@example.edu" } }],
          error: null,
        });
      }
      if (table === "student_lab_batch_assignments") {
        return makeChain({ data: [{ student_id: "stu-1", lab_batch_id: "b-1" }], error: null });
      }
      return makeChain({ data: [], error: null });
    });

    render(
      <MemoryRouter>
        <LabBatchesPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Section A")).toBeTruthy();
      expect(screen.getByText("Rohan")).toBeTruthy();
    });
    expect(screen.getByText(/Current batch: Batch A1/i)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Unassign" })).toBeTruthy();
  });
});
