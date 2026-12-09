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

import { AcademicStructurePage } from "./AcademicStructurePage";

function makeChain(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {};
  const methods = ["select", "order"];
  for (const m of methods) {
    chain[m] = vi.fn(() => chain);
  }
  chain.then = (resolve: (v: unknown) => void) => Promise.resolve(result).then(resolve);
  return chain;
}

describe("AcademicStructurePage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders empty state when no academic years exist", async () => {
    mockFrom.mockImplementation(() => makeChain({ data: [], error: null }));

    render(
      <MemoryRouter>
        <AcademicStructurePage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/No academic years set up yet/i)).toBeTruthy();
    });
  });

  it("renders nested hierarchy and toggles semester sections/subjects", async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === "academic_years") {
        return makeChain({ data: [{ id: "ay-1", name: "2026-27", is_current: true }], error: null });
      }
      if (table === "regulations") {
        return makeChain({ data: [{ id: "r-1", name: "R22", academic_year_id: "ay-1" }], error: null });
      }
      if (table === "programs") {
        return makeChain({ data: [{ id: "p-1", name: "B.E. ECE", regulation_id: "r-1" }], error: null });
      }
      if (table === "semesters") {
        return makeChain({ data: [{ id: "sem-1", number: 3, program_id: "p-1" }], error: null });
      }
      if (table === "sections") {
        return makeChain({ data: [{ id: "sec-1", name: "A", semester_id: "sem-1" }], error: null });
      }
      if (table === "subjects") {
        return makeChain({ data: [{ id: "sub-1", name: "Network Analysis", code: "EC301", semester_id: "sem-1" }], error: null });
      }
      return makeChain({ data: [], error: null });
    });

    render(
      <MemoryRouter>
        <AcademicStructurePage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("2026-27")).toBeTruthy();
    });
    expect(screen.getByText("R22")).toBeTruthy();
    expect(screen.getByText("B.E. ECE")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Semester 3/i }));
    expect(screen.getByText("Network Analysis")).toBeTruthy();
  });
});
