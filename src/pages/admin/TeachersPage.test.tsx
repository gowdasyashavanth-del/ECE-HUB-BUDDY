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

import { TeachersPage } from "./TeachersPage";

function makeChain(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {};
  const methods = ["select", "eq", "ilike", "neq", "order", "limit", "update"];
  for (const m of methods) {
    chain[m] = vi.fn(() => chain);
  }
  chain.then = (resolve: (v: unknown) => void) => Promise.resolve(result).then(resolve);
  return chain;
}

describe("TeachersPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders empty state when no teachers exist", async () => {
    mockFrom.mockImplementation(() => makeChain({ data: [], error: null }));

    render(
      <MemoryRouter>
        <TeachersPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/No teachers yet/i)).toBeTruthy();
    });
  });

  it("renders populated teacher table with Edit and Remove access actions", async () => {
    mockFrom.mockImplementation(() =>
      makeChain({
        data: [{ id: "t-1", full_name: "Prof. Rao", email: "rao@example.edu", phone: "9999999999" }],
        error: null,
      })
    );

    render(
      <MemoryRouter>
        <TeachersPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Prof. Rao")).toBeTruthy();
    });
    expect(screen.getByRole("button", { name: "Edit" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Remove access" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    expect(screen.getByRole("button", { name: "Save" })).toBeTruthy();
  });
});
