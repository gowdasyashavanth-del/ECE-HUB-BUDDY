import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const { mockUseClassTeacher, mockFrom, mockRpc } = vi.hoisted(() => ({
  mockUseClassTeacher: vi.fn(),
  mockFrom: vi.fn(),
  mockRpc: vi.fn(),
}));

vi.mock("../../contexts/ClassTeacherContext", () => ({
  useClassTeacher: () => mockUseClassTeacher(),
}));

vi.mock("../../lib/supabaseClient", () => ({
  supabase: {
    from: mockFrom,
    rpc: mockRpc,
  },
}));

import { TeacherLabBatchesPage } from "./TeacherLabBatchesPage";

function makeChain(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {};
  const methods = ["select", "eq", "order"];
  for (const m of methods) {
    chain[m] = vi.fn(() => chain);
  }
  chain.then = (resolve: (v: unknown) => void) => Promise.resolve(result).then(resolve);
  return chain;
}

describe("TeacherLabBatchesPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRpc.mockResolvedValue({ error: null });
  });

  it("renders empty state when teacher is not a class teacher", () => {
    mockUseClassTeacher.mockReturnValue({
      status: "ready",
      sections: [],
      error: null,
      retry: vi.fn(),
    });

    render(
      <MemoryRouter>
        <TeacherLabBatchesPage />
      </MemoryRouter>
    );

    expect(screen.getByText(/You're not a Class Teacher yet/i)).toBeTruthy();
  });

  it("renders student lab batch assignments for selected section", async () => {
    mockUseClassTeacher.mockReturnValue({
      status: "ready",
      sections: [{ id: "sec-1", name: "A" }],
      error: null,
      retry: vi.fn(),
    });

    mockFrom.mockImplementation((table: string) => {
      if (table === "lab_batches") {
        return makeChain({ data: [{ id: "b-1", name: "Batch A1" }], error: null });
      }
      if (table === "student_assignments") {
        return makeChain({
          data: [{ users: { id: "stu-1", full_name: "Neha", email: "n@example.edu", usn: "1BG23EC003" } }],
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
        <TeacherLabBatchesPage />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByRole("combobox"), { target: { value: "sec-1" } });

    await waitFor(() => {
      expect(screen.getByText("Neha")).toBeTruthy();
    });
    expect(screen.getByText("Batch A1")).toBeTruthy();
  });
});
