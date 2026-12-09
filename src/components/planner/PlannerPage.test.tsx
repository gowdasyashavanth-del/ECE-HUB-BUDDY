import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const { mockUseAuth, mockFetchOverlapping, mockFrom } = vi.hoisted(() => ({
  mockUseAuth: vi.fn(),
  mockFetchOverlapping: vi.fn(),
  mockFrom: vi.fn(),
}));

vi.mock("../../contexts/AuthContext", () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock("../../lib/plannerQueries", () => ({
  fetchOverlapping: mockFetchOverlapping,
}));

vi.mock("../../lib/supabaseClient", () => ({
  supabase: {
    from: mockFrom,
    auth: {
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
    },
  },
}));

import { PlannerPage } from "./PlannerPage";

function makeChain(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {};
  const methods = ["select", "eq", "in", "order", "limit", "gte", "lt"];
  for (const m of methods) {
    chain[m] = vi.fn(() => chain);
  }
  chain.maybeSingle = vi.fn(() => Promise.resolve(result));
  chain.then = (resolve: (v: unknown) => void) => Promise.resolve(result).then(resolve);
  return chain;
}

const tomorrowIso = new Date(Date.now() + 86400000).toISOString();

const sampleEvents = [
  {
    id: "evt-1",
    title: "Signals Assignment 1",
    description: "Submit PDF before deadline",
    event_type: "assignment",
    priority: "high",
    target_scope: "section",
    academic_year_id: null,
    regulation_id: null,
    program_id: null,
    semester_id: null,
    section_id: "sec-1",
    subject_id: "sub-1",
    unit_id: null,
    topic_id: null,
    test_id: null,
    start_at: null,
    end_at: null,
    due_at: tomorrowIso,
    all_day: false,
    anchor_at: tomorrowIso,
    created_by: "teacher-1",
    subjects: { id: "sub-1", name: "Signals & Systems", code: "EC301" },
    sections: { id: "sec-1", name: "A" },
  },
];

describe("PlannerPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFetchOverlapping.mockResolvedValue({ events: sampleEvents, error: null, truncated: false });
    mockFrom.mockImplementation(() => makeChain({ data: [], error: null }));
  });

  it("renders read-only planner for student without Create Event button", async () => {
    mockUseAuth.mockReturnValue({
      profile: { id: "student-1", email: "s@example.edu", role: "student" },
    });

    render(
      <MemoryRouter>
        <PlannerPage role="student" />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Signals Assignment 1")).toBeTruthy();
    });

    expect(screen.queryByRole("button", { name: /\+ Create Event/i })).toBeNull();
    expect(screen.getByRole("tab", { name: "Upcoming" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Month" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Week" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "List" })).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: "List" }));
    expect(screen.getByRole("tab", { name: "List" }).getAttribute("aria-selected")).toBe("true");
  });

  it("opens EventDetail when clicking an event and filters by search", async () => {
    mockUseAuth.mockReturnValue({
      profile: { id: "student-1", email: "s@example.edu", role: "student" },
    });

    render(
      <MemoryRouter>
        <PlannerPage role="student" />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Signals Assignment 1")).toBeTruthy();
    });

    const searchInput = screen.getByLabelText(/Search events/i);
    fireEvent.change(searchInput, { target: { value: "nonexistent" } });
    await waitFor(() => {
      expect(screen.queryByText("Signals Assignment 1")).toBeNull();
    });

    fireEvent.click(screen.getByRole("button", { name: /Clear filters/i }));
    await waitFor(() => {
      expect(screen.getByText("Signals Assignment 1")).toBeTruthy();
    });

    fireEvent.click(screen.getByText("Signals Assignment 1"));
    await waitFor(() => {
      expect(screen.getByText(/Submit PDF before deadline/i)).toBeTruthy();
    });
  });

  it("shows Create Event button for super_admin", async () => {
    mockUseAuth.mockReturnValue({
      profile: { id: "admin-1", email: "a@example.edu", role: "super_admin" },
    });

    render(
      <MemoryRouter>
        <PlannerPage role="super_admin" />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /\+ Create Event/i })).toBeTruthy();
    });
  });
});
