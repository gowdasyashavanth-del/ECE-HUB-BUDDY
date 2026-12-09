import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const h = vi.hoisted(() => ({
  rows: [
    {
      id: "f-1",
      name: "Ohm's Law",
      expression: "V = I × R",
      description: "Voltage across a resistor.",
      example: null,
      subjects: { name: "Network Analysis" },
    },
    {
      id: "f-2",
      name: "Laplace Transform",
      expression: "F(s) = ∫_0^∞ f(t)e^(-st) dt",
      description: null,
      example: null,
      subjects: { name: "Control Systems" },
    },
  ],
}));

vi.mock("../../lib/supabaseClient", () => {
  function makeQuery() {
    const chain: Record<string, any> = {
      select: () => chain,
      order: () => chain,
      then: (resolve: (v: { data: any; error: null }) => void) =>
        Promise.resolve({ data: h.rows, error: null }).then(resolve),
    };
    return chain;
  }

  return { supabase: { from: () => makeQuery() } };
});

import { FormulaHubPage } from "./FormulaHubPage";

describe("FormulaHubPage", () => {
  it("renders formulas with overflow-x-auto containers and filters by search", async () => {
    const { container } = render(<FormulaHubPage />);

    await waitFor(() => {
      expect(screen.getByText("Ohm's Law")).toBeTruthy();
    });

    expect(screen.getByText("V = I × R")).toBeTruthy();
    expect(screen.getByText("F(s) = ∫_0^∞ f(t)e^(-st) dt")).toBeTruthy();
    expect(container.querySelectorAll(".overflow-x-auto").length).toBeGreaterThan(0);

    fireEvent.change(screen.getByLabelText("Search formulas"), { target: { value: "Laplace" } });
    await waitFor(() => {
      expect(screen.queryByText("Ohm's Law")).toBeNull();
    });
    expect(screen.getByText("Laplace Transform")).toBeTruthy();
  });
});
