import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const { mockGetPairStats, mockGetRoster } = vi.hoisted(() => ({
  mockGetPairStats: vi.fn(),
  mockGetRoster: vi.fn(),
}));

vi.mock("../../lib/analytics", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/analytics")>();
  return {
    ...actual,
    getPairStats: mockGetPairStats,
    getRoster: mockGetRoster,
  };
});

import { TeacherAnalyticsPage } from "./TeacherAnalyticsPage";

describe("TeacherAnalyticsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetRoster.mockResolvedValue({ data: [], error: null });
  });

  it("renders loading state initially", () => {
    mockGetPairStats.mockReturnValue(new Promise(() => {}));

    render(
      <MemoryRouter>
        <TeacherAnalyticsPage />
      </MemoryRouter>
    );

    expect(screen.getByText(/Loading analytics/i)).toBeTruthy();
  });

  it("renders error state when getPairStats fails", async () => {
    mockGetPairStats.mockResolvedValue({ data: [], error: "Permission denied" });

    render(
      <MemoryRouter>
        <TeacherAnalyticsPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Permission denied/i)).toBeTruthy();
    });
  });

  it("renders empty state when teacher has no assigned pairs", async () => {
    mockGetPairStats.mockResolvedValue({ data: [], error: null });

    render(
      <MemoryRouter>
        <TeacherAnalyticsPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/No analytics yet/i)).toBeTruthy();
    });
  });

  it("renders populated pair stats and filters student roster by search", async () => {
    mockGetPairStats.mockResolvedValue({
      data: [
        {
          subject_id: "sub-1",
          subject_name: "VLSI Design",
          subject_code: "EC401",
          section_id: "sec-1",
          section_name: "A",
          semester_number: 7,
          students: 30,
          total_attempts: 25,
          students_with_attempts: 20,
          avg_score_pct: 78.5,
          avg_content_pct: 64.0,
          tests_available: 2,
          students_no_attempts: 10,
          content_total: 10,
          students_zero_content: 2,
          students_inactive_14d: 3,
        },
      ],
      error: null,
    });
    mockGetRoster.mockResolvedValue({
      data: [
        {
          student_id: "stu-1",
          full_name: "Kiran Kumar",
          usn: "1BG23EC010",
          subject_id: "sub-1",
          subject_name: "VLSI Design",
          section_name: "A",
          content_done: 5,
          content_total: 10,
          tests_attempted: 2,
          tests_available: 2,
          avg_latest_pct: 85,
          last_activity: "2026-10-05T10:00:00Z",
        },
        {
          student_id: "stu-2",
          full_name: "Priya Nair",
          usn: "1BG23EC011",
          subject_id: "sub-1",
          subject_name: "VLSI Design",
          section_name: "A",
          content_done: 0,
          content_total: 10,
          tests_attempted: 0,
          tests_available: 2,
          avg_latest_pct: null,
          last_activity: null,
        },
      ],
      error: null,
    });

    render(
      <MemoryRouter>
        <TeacherAnalyticsPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Kiran Kumar")).toBeTruthy();
    });

    expect(screen.getByText("Priya Nair")).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/Search students/i), { target: { value: "Kiran" } });
    await waitFor(() => {
      expect(screen.queryByText("Priya Nair")).toBeNull();
    });
    expect(screen.getByText("Kiran Kumar")).toBeTruthy();
  });
});
