import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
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

import { ClassTeachersPage } from "./ClassTeachersPage";

function makeChain(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {};
  const methods = ["select", "eq", "order"];
  for (const m of methods) {
    chain[m] = vi.fn(() => chain);
  }
  chain.then = (resolve: (v: unknown) => void) => Promise.resolve(result).then(resolve);
  return chain;
}

describe("ClassTeachersPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRpc.mockResolvedValue({ error: null });
  });

  it("renders empty state when no teachers exist", async () => {
    mockFrom.mockImplementation(() => makeChain({ data: [], error: null }));

    render(
      <MemoryRouter>
        <ClassTeachersPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/No teachers yet/i)).toBeTruthy();
    });
  });

  it("renders section class teacher and opens Change selector", async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === "users") {
        return makeChain({
          data: [{ id: "t-1", full_name: "Prof. Rao", email: "rao@example.edu" }],
          error: null,
        });
      }
      if (table === "sections") {
        return makeChain({
          data: [{ id: "sec-1", name: "A", semesters: { number: 3, programs: { name: "ECE" } } }],
          error: null,
        });
      }
      if (table === "class_teacher_assignments") {
        return makeChain({
          data: [{ id: "ct-1", section_id: "sec-1", teacher_id: "t-1", assigned_at: "2026-10-01T00:00:00Z" }],
          error: null,
        });
      }
      return makeChain({ data: [], error: null });
    });

    render(
      <MemoryRouter>
        <ClassTeachersPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Section A")).toBeTruthy();
      expect(screen.getByText("Prof. Rao")).toBeTruthy();
    });

    expect(screen.getByRole("button", { name: "Remove" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Change" }));
    expect(screen.getByRole("button", { name: "Save" })).toBeTruthy();
  });
});
