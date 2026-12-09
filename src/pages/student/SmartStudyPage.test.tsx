import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const h = vi.hoisted(() => ({
  smartRes: { data: [] as any[], error: null as string | null },
  summaryRes: {
    data: {
      overall_progress_pct: 42,
      avg_latest_pct: 80,
      subjects_count: 6,
      content_completed: 5,
      content_total: 12,
      xp: 10,
      streak: 1,
      tests_available: 2,
      tests_available_attempted: 1,
      achievements_count: 2,
    },
    error: null as string | null,
  },
}));

vi.mock("../../lib/smartStudy", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/smartStudy")>();
  return {
    ...actual,
    getSmartStudy: vi.fn(() => Promise.resolve(h.smartRes)),
  };
});

vi.mock("../../lib/analytics", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/analytics")>();
  return {
    ...actual,
    getStudentSummary: vi.fn(() => Promise.resolve(h.summaryRes)),
  };
});

import { SmartStudyPage } from "./SmartStudyPage";

describe("SmartStudyPage", () => {
  it("renders empty state when there are no recommendations", async () => {
    h.smartRes = { data: [], error: null };
    render(<MemoryRouter><SmartStudyPage /></MemoryRouter>);

    expect(screen.getByText("Loading Smart Study…")).toBeTruthy();

    await waitFor(() => {
      expect(screen.getByText("You're all caught up.")).toBeTruthy();
      expect(screen.getByText("42%")).toBeTruthy();
    });
  });

  it("renders error alert with Retry and recovers with populated recommendations", async () => {
    h.smartRes = { data: [], error: "Couldn't load recommendations." };
    render(<MemoryRouter><SmartStudyPage /></MemoryRouter>);

    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeTruthy();
    });

    h.smartRes = {
      data: [
        {
          rec_id: "rec-1",
          priority: "high",
          category: "content",
          action_type: "study_topic",
          title: "Complete Transfer Functions",
          reason: "You have unread lecture notes in Unit 1.",
          due_at: null,
          subject_id: "sub-1",
          subject_name: "Control Systems",
          unit_id: "u-1",
          topic_id: "top-1",
          test_id: null,
        },
      ],
      error: null,
    };

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));

    await waitFor(() => {
      expect(screen.getByText("Complete Transfer Functions")).toBeTruthy();
    });
    expect(screen.getByText("Control Systems")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Refresh" })).toBeTruthy();
  });
});
