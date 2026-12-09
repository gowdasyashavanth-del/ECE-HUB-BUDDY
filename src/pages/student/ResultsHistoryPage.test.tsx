import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const h = vi.hoisted(() => ({
  rows: [] as Array<any>,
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

import { ResultsHistoryPage } from "./ResultsHistoryPage";

describe("ResultsHistoryPage", () => {
  it("renders empty state when no test attempts exist", async () => {
    h.rows = [];
    render(<ResultsHistoryPage />);

    await waitFor(() => {
      expect(screen.getByText("No test attempts yet")).toBeTruthy();
    });
  });

  it("renders populated results and filters by subject", async () => {
    h.rows = [
      {
        id: "r-1",
        score: 9,
        total: 10,
        created_at: "2026-12-01T10:00:00Z",
        tests: { title: "Signals Quiz", subject_id: "sub-1", subjects: { name: "Signals" } },
      },
      {
        id: "r-2",
        score: 7,
        total: 10,
        created_at: "2026-12-02T10:00:00Z",
        tests: { title: "Digital Quiz", subject_id: "sub-2", subjects: { name: "Digital Design" } },
      },
    ];
    render(<ResultsHistoryPage />);

    await waitFor(() => {
      expect(screen.getAllByText("Signals Quiz").length).toBeGreaterThan(0);
    });
    expect(screen.getAllByText("Digital Quiz").length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Export CSV" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Export PDF" })).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Filter by Subject"), { target: { value: "sub-1" } });
    expect(screen.getAllByText("Signals Quiz").length).toBeGreaterThan(0);
    expect(screen.queryByText("Digital Quiz")).toBeNull();
  });
});
