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

import { AdminDashboard } from "./AdminDashboard";

function makeChain(result: { data?: unknown; count?: number; error: unknown }) {
  const chain: Record<string, unknown> = {};
  const methods = ["select", "eq"];
  for (const m of methods) {
    chain[m] = vi.fn(() => chain);
  }
  chain.maybeSingle = vi.fn(() => Promise.resolve(result));
  chain.then = (resolve: (v: unknown) => void) => Promise.resolve(result).then(resolve);
  return chain;
}

describe("AdminDashboard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders error state when statistics query fails", async () => {
    mockFrom.mockImplementation(() => makeChain({ data: null, count: 0, error: { message: "DB error" } }));

    render(
      <MemoryRouter>
        <AdminDashboard />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Try again/i })).toBeTruthy();
    });
  });

  it("renders platform overview counts and current academic year", async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === "academic_years") {
        return makeChain({ data: { name: "2026-27" }, count: 2, error: null });
      }
      if (table === "sections") {
        return makeChain({ count: 6, error: null });
      }
      if (table === "class_teacher_assignments") {
        return makeChain({ count: 4, error: null });
      }
      return makeChain({ count: 10, error: null });
    });

    render(
      <MemoryRouter>
        <AdminDashboard />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Platform overview")).toBeTruthy();
    });
    expect(screen.getByText("2026-27")).toBeTruthy();
    expect(screen.getByText("Sections without Class Teacher")).toBeTruthy();
    expect(screen.getAllByText("2").length).toBeGreaterThan(0);
  });
});
