import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const { mockUseAuth, mockFrom, mockResolveScopeLabels } = vi.hoisted(() => ({
  mockUseAuth: vi.fn(),
  mockFrom: vi.fn(),
  mockResolveScopeLabels: vi.fn(),
}));

vi.mock("../../contexts/AuthContext", () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock("../../lib/supabaseClient", () => ({
  supabase: {
    from: mockFrom,
    auth: {
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
    },
  },
}));

vi.mock("../../lib/posterUpload", () => ({
  uploadPoster: vi.fn(),
  deletePoster: vi.fn(),
  validatePosterFile: () => null,
  PosterImage: ({ alt }: { alt?: string }) => <div data-testid="poster-image">{alt ?? "Poster"}</div>,
}));

vi.mock("../../lib/announcementScope", () => ({
  resolveScopeLabels: mockResolveScopeLabels,
  scopeDisplay: () => "Section A",
  SCOPE_LABELS: {
    all: "All Users",
    academic_year: "Academic Year",
    regulation: "Regulation",
    program: "Program",
    semester: "Semester",
    section: "Section",
  },
}));

import { AnnouncementManager } from "./AnnouncementManager";

function makeChain(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {};
  const methods = ["select", "eq", "order", "insert", "delete"];
  for (const m of methods) {
    chain[m] = vi.fn(() => chain);
  }
  chain.single = vi.fn(() => Promise.resolve(result));
  chain.then = (resolve: (v: unknown) => void) => Promise.resolve(result).then(resolve);
  return chain;
}

describe("AnnouncementManager", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockResolveScopeLabels.mockResolvedValue({});
  });

  function setupTables() {
    mockFrom.mockImplementation((table: string) => {
      if (table === "teacher_assignments") {
        return makeChain({
          data: [{ section_id: "sec-1", sections: { name: "A", semesters: { number: 3, programs: { name: "ECE" } } } }],
          error: null,
        });
      }
      if (table === "class_teacher_assignments") {
        return makeChain({ data: [], error: null });
      }
      if (table === "announcements") {
        return makeChain({
          data: [
            {
              id: "ann-1",
              title: "Lab Viva Notice",
              body: "Bring records on Monday.",
              scope_type: "section",
              scope_id: "sec-1",
              image_url: null,
              created_at: "2026-10-05T10:00:00Z",
            },
          ],
          error: null,
        });
      }
      return makeChain({ data: [], error: null });
    });
  }

  it("renders teacher announcements without Delete button and restricts form to assigned sections", async () => {
    mockUseAuth.mockReturnValue({
      profile: { id: "teacher-1", email: "t@example.edu", role: "teacher" },
    });
    setupTables();

    render(
      <MemoryRouter>
        <AnnouncementManager />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Lab Viva Notice")).toBeTruthy();
    });
    expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /\+ New Announcement/i }));
    expect(screen.getByText("New Announcement")).toBeTruthy();
    expect(screen.queryByText("All Users")).toBeNull();
  });

  it("renders Delete button and full Scope selector for super_admin", async () => {
    mockUseAuth.mockReturnValue({
      profile: { id: "admin-1", email: "a@example.edu", role: "super_admin" },
    });
    setupTables();

    render(
      <MemoryRouter>
        <AnnouncementManager />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Lab Viva Notice")).toBeTruthy();
    });
    expect(screen.getByRole("button", { name: "Delete" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /\+ New Announcement/i }));
    expect(screen.getByText("All Users")).toBeTruthy();
  });
});
