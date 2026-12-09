import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const { mockUseAuth, mockFrom, mockRpc } = vi.hoisted(() => ({
  mockUseAuth: vi.fn(),
  mockFrom: vi.fn(),
  mockRpc: vi.fn(),
}));

vi.mock("../../contexts/AuthContext", () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock("../../lib/supabaseClient", () => ({
  supabase: {
    from: mockFrom,
    rpc: mockRpc,
  },
}));

import { MyStudentsPage } from "./MyStudentsPage";

function makeChain(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {};
  const methods = ["select", "eq", "in", "order"];
  for (const m of methods) {
    chain[m] = vi.fn(() => chain);
  }
  chain.then = (resolve: (v: unknown) => void) => Promise.resolve(result).then(resolve);
  return chain;
}

describe("MyStudentsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue({
      profile: { id: "teacher-1", email: "t@example.edu", role: "teacher" },
    });
    mockRpc.mockResolvedValue({ data: [], error: null });
  });

  it("renders empty state when teacher has no sections", async () => {
    mockFrom.mockImplementation(() => makeChain({ data: [], error: null }));

    render(
      <MemoryRouter>
        <MyStudentsPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/No sections assigned yet/i)).toBeTruthy();
    });
  });

  it("renders section roster and opens Assign Student dialog", async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === "teacher_assignments") {
        return makeChain({
          data: [
            {
              section_id: "sec-1",
              subjects: { name: "Embedded Systems" },
              sections: { id: "sec-1", name: "B", semesters: { number: 5, programs: { name: "ECE" } } },
            },
          ],
          error: null,
        });
      }
      if (table === "student_assignments") {
        return makeChain({
          data: [
            {
              section_id: "sec-1",
              student_id: "stu-1",
              users: { id: "stu-1", full_name: "Deepak", email: "d@example.edu", usn: "1BG23EC020", xp: 50, streak: 2 },
            },
          ],
          error: null,
        });
      }
      return makeChain({ data: [], error: null });
    });

    render(
      <MemoryRouter>
        <MyStudentsPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Section B")).toBeTruthy();
      expect(screen.getByText("Deepak")).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: /\+ Assign Student/i }));
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByLabelText(/^Student$/i)).toBeTruthy();
  });
});
