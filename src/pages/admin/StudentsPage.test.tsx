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

import { StudentsPage } from "./StudentsPage";

function makeChain(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {};
  const methods = ["select", "eq", "order", "update"];
  for (const m of methods) {
    chain[m] = vi.fn(() => chain);
  }
  chain.then = (resolve: (v: unknown) => void) => Promise.resolve(result).then(resolve);
  return chain;
}

describe("StudentsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders empty state when no students exist", async () => {
    mockFrom.mockImplementation(() => makeChain({ data: [], error: null }));

    render(
      <MemoryRouter>
        <StudentsPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/No students yet/i)).toBeTruthy();
    });
  });

  it("renders students and filters by debounced search", async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === "users") {
        return makeChain({
          data: [
            { id: "s-1", full_name: "Asha Rao", email: "asha@example.edu", usn: "1BG23EC001", xp: 100 },
            { id: "s-2", full_name: "Kiran M", email: "kiran@example.edu", usn: "1BG23EC002", xp: 50 },
          ],
          error: null,
        });
      }
      return makeChain({ data: [], error: null });
    });

    render(
      <MemoryRouter>
        <StudentsPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Asha Rao")).toBeTruthy();
      expect(screen.getByText("Kiran M")).toBeTruthy();
    });

    fireEvent.change(screen.getByPlaceholderText(/Search by name, email, or USN/i), {
      target: { value: "Asha" },
    });

    await waitFor(() => {
      expect(screen.queryByText("Kiran M")).toBeNull();
    });
    expect(screen.getByText("Asha Rao")).toBeTruthy();
  });
});
