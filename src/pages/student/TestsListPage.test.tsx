import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const h = vi.hoisted(() => ({
  tests: [] as Array<{ id: string; title: string; duration_min: number | null; subjects: { name: string } | null }>,
  results: [] as Array<{ test_id: string; score: number; total: number; created_at: string }>,
}));

vi.mock("../../lib/supabaseClient", () => {
  function makeQuery(table: string) {
    const chain: Record<string, any> = {
      select: () => chain,
      eq: () => chain,
      order: () => chain,
      then: (resolve: (v: { data: any; error: null }) => void) => {
        if (table === "tests") return Promise.resolve({ data: h.tests, error: null }).then(resolve);
        if (table === "results") return Promise.resolve({ data: h.results, error: null }).then(resolve);
        return Promise.resolve({ data: [], error: null }).then(resolve);
      },
    };
    return chain;
  }

  return { supabase: { from: (table: string) => makeQuery(table) } };
});

import { TestsListPage } from "./TestsListPage";

describe("TestsListPage", () => {
  it("renders empty state when no published tests exist", async () => {
    h.tests = [];
    h.results = [];
    render(<MemoryRouter><TestsListPage /></MemoryRouter>);

    await waitFor(() => {
      expect(screen.getByText("No tests available yet")).toBeTruthy();
    });
  });

  it("renders available tests, duration, best score badge, and Start/Retake actions", async () => {
    h.tests = [
      { id: "t-1", title: "Module 1 Quiz", duration_min: 20, subjects: { name: "Control Systems" } },
      { id: "t-2", title: "Practice Test", duration_min: null, subjects: { name: "Digital Design" } },
    ];
    h.results = [{ test_id: "t-1", score: 8, total: 10, created_at: "2026-12-01T10:00:00Z" }];
    render(<MemoryRouter><TestsListPage /></MemoryRouter>);

    await waitFor(() => {
      expect(screen.getByText("Module 1 Quiz")).toBeTruthy();
    });

    expect(screen.getByText("20 min")).toBeTruthy();
    expect(screen.getByText("No time limit")).toBeTruthy();
    expect(screen.getByText("Best: 8/10")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Retake Test →" }).getAttribute("href")).toBe("/student/tests/t-1");
    expect(screen.getByRole("link", { name: "Start Test →" }).getAttribute("href")).toBe("/student/tests/t-2");
  });
});
