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

import { AcademicEntityManager } from "./AcademicEntityManager";
import { ENTITY_CONFIGS } from "../../pages/admin/academic/entityConfigs";

function makeChain(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {};
  const methods = ["select", "order", "eq", "insert", "update", "delete"];
  for (const m of methods) {
    chain[m] = vi.fn(() => chain);
  }
  chain.then = (resolve: (v: unknown) => void) => Promise.resolve(result).then(resolve);
  return chain;
}

describe("AcademicEntityManager", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("hides Delete button when disableDelete is true (topics)", async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === "topics") {
        return makeChain({
          data: [{ id: "t-1", name: "KVL & KCL", unit_id: "u-1", units: { name: "DC Circuits", subjects: { name: "Circuits" } } }],
          error: null,
        });
      }
      return makeChain({ data: [{ id: "u-1", name: "DC Circuits", subjects: { name: "Circuits" } }], error: null });
    });

    render(
      <MemoryRouter>
        <AcademicEntityManager config={ENTITY_CONFIGS.topics} />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("KVL & KCL")).toBeTruthy();
    });
    expect(screen.getByRole("button", { name: "Edit" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
  });

  it("shows Delete button and opens create form for academic-years", async () => {
    mockFrom.mockImplementation(() =>
      makeChain({ data: [{ id: "ay-1", name: "2026-27", is_current: true }], error: null })
    );

    render(
      <MemoryRouter>
        <AcademicEntityManager config={ENTITY_CONFIGS["academic-years"]} />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("2026-27")).toBeTruthy();
    });
    expect(screen.getByRole("button", { name: "Delete" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /\+ Add Academic Year/i }));
    expect(screen.getByText("New Academic Year")).toBeTruthy();
  });
});
