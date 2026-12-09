import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const { mockFrom, mockGetAdminOverview, mockGetPairStats } = vi.hoisted(() => ({
  mockFrom: vi.fn(),
  mockGetAdminOverview: vi.fn(),
  mockGetPairStats: vi.fn(),
}));

vi.mock("../../lib/supabaseClient", () => ({
  supabase: {
    from: mockFrom,
  },
}));

vi.mock("../../lib/analytics", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/analytics")>();
  return {
    ...actual,
    getAdminOverview: mockGetAdminOverview,
    getPairStats: mockGetPairStats,
  };
});

import { AdminAnalyticsPage } from "./AdminAnalyticsPage";

function makeChain(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {};
  const methods = ["select", "order"];
  for (const m of methods) {
    chain[m] = vi.fn(() => chain);
  }
  chain.then = (resolve: (v: unknown) => void) => Promise.resolve(result).then(resolve);
  return chain;
}

describe("AdminAnalyticsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFrom.mockImplementation(() => makeChain({ data: [], error: null }));
  });

  it("renders error state when overview query fails", async () => {
    mockGetAdminOverview.mockResolvedValue({ data: null, error: "Overview failed" });
    mockGetPairStats.mockResolvedValue({ data: [], error: null });

    render(
      <MemoryRouter>
        <AdminAnalyticsPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Overview failed/i)).toBeTruthy();
    });
  });

  it("renders populated command center metrics and pair performance", async () => {
    mockGetAdminOverview.mockResolvedValue({
      data: {
        people: { students: 120, teachers: 12 },
        structure: {
          academic_years: 2,
          regulations: 2,
          regulations_active: 1,
          programs: 1,
          programs_active: 1,
          semesters: 8,
          sections: 6,
          subjects: 24,
          units: 96,
          topics: 320,
        },
        content: {
          subjects_with_published: 18,
          topics_with_published: 120,
          completion_records: 400,
          completions_possible: 800,
          published: 150,
          total: 200,
        },
        notes: { pairs_with_notes: 10, section_subject_pairs: 20, total: 35 },
        formulas: { subjects_with_formulas: 12, total: 60 },
        tests: { total: 14, published: 10, attempts: 80, tests_with_attempts: 9, students_attempted: 60, avg_latest_pct: 74.5 },
        planner: { total: 18, upcoming: 6, next_30_days: 9, by_type: { exam: 4 } },
        announcements: { total: 8, last_30_days: 3, by_scope: { all: 2 } },
      },
      error: null,
    });
    mockGetPairStats.mockResolvedValue({
      data: [
        {
          section_id: "sec-1",
          subject_id: "sub-1",
          subject_name: "Analog Circuits",
          semester_number: 3,
          section_name: "A",
          students: 40,
          content_total: 10,
          avg_content_pct: 60,
          tests_available: 2,
          students_with_attempts: 30,
          avg_score_pct: 76,
        },
      ],
      error: null,
    });

    render(
      <MemoryRouter>
        <AdminAnalyticsPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Academic Command Center")).toBeTruthy();
      expect(screen.getByText("Learning coverage")).toBeTruthy();
    });
    expect(screen.getByText("120")).toBeTruthy();
  });
});
