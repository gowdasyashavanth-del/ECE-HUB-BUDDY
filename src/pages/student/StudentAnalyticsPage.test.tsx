import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const {
  mockUseAuth,
  mockGetStudentSummary,
  mockGetStudentSubjects,
  mockGetStudentTests,
  mockFetchNotOver,
  mockFrom,
} = vi.hoisted(() => ({
  mockUseAuth: vi.fn(),
  mockGetStudentSummary: vi.fn(),
  mockGetStudentSubjects: vi.fn(),
  mockGetStudentTests: vi.fn(),
  mockFetchNotOver: vi.fn(),
  mockFrom: vi.fn(),
}));

vi.mock("../../contexts/AuthContext", () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock("../../lib/analytics", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/analytics")>();
  return {
    ...actual,
    getStudentSummary: mockGetStudentSummary,
    getStudentSubjects: mockGetStudentSubjects,
    getStudentTests: mockGetStudentTests,
  };
});

vi.mock("../../lib/plannerQueries", () => ({
  fetchNotOver: mockFetchNotOver,
}));

vi.mock("../../lib/supabaseClient", () => ({
  supabase: {
    from: mockFrom,
  },
}));

import { StudentAnalyticsPage } from "./StudentAnalyticsPage";

function makeChain(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {};
  const methods = ["select", "eq", "in", "order", "limit", "gte", "lt"];
  for (const m of methods) {
    chain[m] = vi.fn(() => chain);
  }
  chain.then = (resolve: (v: unknown) => void) => Promise.resolve(result).then(resolve);
  return chain;
}

describe("StudentAnalyticsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue({
      profile: { id: "student-1", email: "s@example.edu", role: "student" },
    });
    mockFetchNotOver.mockResolvedValue({ events: [], error: null });
    mockFrom.mockImplementation(() => makeChain({ data: [], error: null }));
  });

  it("renders loading state while analytics queries are pending", () => {
    mockGetStudentSummary.mockReturnValue(new Promise(() => {}));
    mockGetStudentSubjects.mockReturnValue(new Promise(() => {}));
    mockGetStudentTests.mockReturnValue(new Promise(() => {}));

    render(
      <MemoryRouter>
        <StudentAnalyticsPage />
      </MemoryRouter>
    );

    expect(screen.getByText(/Loading your analytics/i)).toBeTruthy();
  });

  it("renders error state when primary analytics fail", async () => {
    mockGetStudentSummary.mockResolvedValue({ data: null, error: "RPC failed" });
    mockGetStudentSubjects.mockResolvedValue({ data: [], error: null });
    mockGetStudentTests.mockResolvedValue({ data: [], error: null });

    render(
      <MemoryRouter>
        <StudentAnalyticsPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/RPC failed/i)).toBeTruthy();
    });
  });

  it("renders empty subjects notice when student has no semester assignment", async () => {
    mockGetStudentSummary.mockResolvedValue({
      data: {
        xp: 0,
        streak: 0,
        tests_attempted: 0,
        achievements_count: 0,
        subjects_count: 0,
        completed_topics: 0,
        total_topics: 0,
      },
      error: null,
    });
    mockGetStudentSubjects.mockResolvedValue({ data: [], error: null });
    mockGetStudentTests.mockResolvedValue({ data: [], error: null });

    render(
      <MemoryRouter>
        <StudentAnalyticsPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(
        screen.getByText(/You aren't assigned to a semester yet, so there are no subjects to show/i)
      ).toBeTruthy();
    });
  });

  it("renders populated KPIs, subject progress, and partial sideErrors alert without altering values", async () => {
    mockGetStudentSummary.mockResolvedValue({
      data: {
        xp: 420,
        streak: 5,
        tests_attempted: 3,
        total_attempts: 4,
        best_pct: 90,
        avg_latest_pct: 80,
        avg_first_pct: 75,
        tests_available_attempted: 3,
        tests_available: 4,
        achievements_count: 2,
        subjects_count: 1,
        completed_topics: 4,
        total_topics: 8,
      },
      error: null,
    });
    mockGetStudentSubjects.mockResolvedValue({
      data: [
        {
          subject_id: "sub-1",
          subject_name: "Analog Circuits",
          subject_code: "EC302",
          content_completed: 4,
          content_total: 8,
          progress_pct: 50,
          tests_attempted: 1,
          tests_available: 2,
          avg_latest_pct: 80,
        },
      ],
      error: null,
    });
    mockGetStudentTests.mockResolvedValue({
      data: [
        {
          test_id: "test-1",
          title: "Op-Amp Quiz",
          attempts_count: 1,
          first_pct: 80,
          latest_pct: 80,
          best_pct: 80,
        },
      ],
      error: null,
    });
    mockFrom.mockImplementation((table: string) => {
      if (table === "results") {
        return makeChain({ data: null, error: { message: "Results timeout" } });
      }
      return makeChain({ data: [], error: null });
    });

    render(
      <MemoryRouter>
        <StudentAnalyticsPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Overall progress")).toBeTruthy();
    });

    expect(screen.getByText("420")).toBeTruthy();
    expect(screen.getByText(/5 days/i)).toBeTruthy();
    expect(screen.getByText("Analog Circuits")).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toMatch(/Some sections couldn't be loaded/i);
  });
});
