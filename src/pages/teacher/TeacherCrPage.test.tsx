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

import { TeacherCrPage } from "./TeacherCrPage";

function makeChain(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {};
  const methods = ["select", "eq", "order"];
  for (const m of methods) {
    chain[m] = vi.fn(() => chain);
  }
  chain.then = (resolve: (v: unknown) => void) => Promise.resolve(result).then(resolve);
  return chain;
}

describe("TeacherCrPage", () => {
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
        <TeacherCrPage />
      </MemoryRouter>
    );

    expect(screen.getByText(/You're not a Class Teacher yet/i)).toBeTruthy();
  });

  it("renders CR1 and CR2 cards for selected class-teacher section", async () => {
    mockUseClassTeacher.mockReturnValue({
      status: "ready",
      sections: [{ id: "sec-1", name: "A" }],
      error: null,
      retry: vi.fn(),
    });

    mockFrom.mockImplementation((table: string) => {
      if (table === "student_assignments") {
        return makeChain({
          data: [
            { users: { id: "stu-1", full_name: "Aditi", email: "a@example.edu", usn: "1BG23EC001" } },
            { users: { id: "stu-2", full_name: "Vikram", email: "v@example.edu", usn: "1BG23EC002" } },
          ],
          error: null,
        });
      }
      if (table === "cr_designations") {
        return makeChain({
          data: [{ id: "cr-1", student_id: "stu-1", designation: "CR1" }],
          error: null,
        });
      }
      return makeChain({ data: [], error: null });
    });

    render(
      <MemoryRouter>
        <TeacherCrPage />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByRole("combobox"), { target: { value: "sec-1" } });

    await waitFor(() => {
      expect(screen.getByText("CR1")).toBeTruthy();
      expect(screen.getByText("CR2")).toBeTruthy();
      expect(screen.getAllByText("Aditi").length).toBeGreaterThan(0);
    });
    expect(screen.getByRole("button", { name: "End" })).toBeTruthy();
    expect(screen.getByText("Not assigned")).toBeTruthy();
  });
});
