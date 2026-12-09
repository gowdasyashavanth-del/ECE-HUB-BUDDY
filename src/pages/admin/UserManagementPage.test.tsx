import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const { mockFrom, mockInvoke, mockRpc } = vi.hoisted(() => ({
  mockFrom: vi.fn(),
  mockInvoke: vi.fn(),
  mockRpc: vi.fn(),
}));

vi.mock("../../lib/supabaseClient", () => ({
  supabase: {
    from: mockFrom,
    rpc: mockRpc,
    functions: { invoke: mockInvoke },
    auth: { resetPasswordForEmail: vi.fn().mockResolvedValue({ error: null }) },
  },
}));

import { UserManagementPage } from "./UserManagementPage";

function makeChain(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {};
  const methods = ["select", "eq", "in", "order", "update", "insert"];
  for (const m of methods) {
    chain[m] = vi.fn(() => chain);
  }
  chain.then = (resolve: (v: unknown) => void) => Promise.resolve(result).then(resolve);
  return chain;
}

describe("UserManagementPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFrom.mockImplementation((table: string) => {
      if (table === "users") {
        return makeChain({
          data: [
            { id: "s-1", full_name: "Asha", email: "asha@example.edu", role: "student", usn: "1BG23EC001", employee_id: null, created_at: "2026-10-01T00:00:00Z" },
            { id: "t-1", full_name: "Prof. Rao", email: "rao@example.edu", role: "teacher", usn: null, employee_id: "EMP01", created_at: "2026-10-01T00:00:00Z" },
          ],
          error: null,
        });
      }
      return makeChain({ data: [], error: null });
    });
  });

  it("renders Students and Teachers tabs, Add Student form, and Teacher Demote action", async () => {
    render(
      <MemoryRouter>
        <UserManagementPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Asha")).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: /\+ Add Student/i }));
    expect(screen.getByText("Add Student")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Create Student" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Teachers" }));
    expect(screen.getByText("Prof. Rao")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Demote to Student" })).toBeTruthy();
  });
});
