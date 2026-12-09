import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const { mockUseAuth, mockFrom, mockUploadPoster, mockDeletePoster, mockResolveScopeLabels } = vi.hoisted(() => ({
  mockUseAuth: vi.fn(),
  mockFrom: vi.fn(),
  mockUploadPoster: vi.fn(),
  mockDeletePoster: vi.fn(),
  mockResolveScopeLabels: vi.fn(),
}));

vi.mock("../../contexts/AuthContext", () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock("../../lib/supabaseClient", () => ({
  supabase: {
    from: mockFrom,
  },
}));

vi.mock("../../lib/posterUpload", () => ({
  uploadPoster: mockUploadPoster,
  deletePoster: mockDeletePoster,
  validatePosterFile: () => null,
  PosterImage: ({ alt }: { alt?: string }) => <div data-testid="poster-image">{alt ?? "Poster"}</div>,
  POSTER_ACCEPT: "image/png,image/jpeg,image/webp",
  POSTER_MAX_MB: 5,
}));

vi.mock("../../lib/announcementScope", () => ({
  resolveScopeLabels: mockResolveScopeLabels,
  scopeDisplay: () => "Section",
}));

import { AnnouncementsFeed } from "./AnnouncementsFeed";

function makeChain(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {};
  const methods = ["select", "eq", "order", "limit", "insert", "delete", "in", "is"];
  for (const m of methods) {
    chain[m] = vi.fn(() => chain);
  }
  chain.maybeSingle = vi.fn(() => Promise.resolve(result));
  chain.single = vi.fn(() => Promise.resolve(result));
  chain.then = (resolve: (v: unknown) => void) => Promise.resolve(result).then(resolve);
  return chain;
}

describe("AnnouncementsFeed", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockResolveScopeLabels.mockResolvedValue({});
    mockUseAuth.mockReturnValue({
      profile: { id: "student-1", email: "s@example.edu", role: "student", full_name: "Test Student" },
    });
  });

  it("renders loading state initially", () => {
    mockFrom.mockImplementation(() => ({
      select: () => ({
        order: () => new Promise(() => {}),
        eq: () => ({
          eq: () => ({
            maybeSingle: () => new Promise(() => {}),
          }),
        }),
      }),
    }));

    render(
      <MemoryRouter>
        <AnnouncementsFeed />
      </MemoryRouter>
    );

    expect(screen.getByText(/Loading announcements/i)).toBeTruthy();
  });

  it("renders error state when announcements query fails", async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === "announcements") {
        return makeChain({ data: null, error: { message: "Network failure" } });
      }
      return makeChain({ data: null, error: null });
    });

    render(
      <MemoryRouter>
        <AnnouncementsFeed />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Try again/i })).toBeTruthy();
    });
  });

  it("renders empty state for normal student without CR compose button", async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === "announcements") {
        return makeChain({ data: [], error: null });
      }
      if (table === "cr_designations") {
        return makeChain({ data: null, error: null });
      }
      return makeChain({ data: [], error: null });
    });

    render(
      <MemoryRouter>
        <AnnouncementsFeed />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/No announcements yet/i)).toBeTruthy();
    });
    expect(screen.queryByRole("button", { name: /\+ Post to My Section/i })).toBeNull();
  });

  it("renders populated announcements and allows CR to open compose form and delete own post", async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === "announcements") {
        return makeChain({
          data: [
            {
              id: "ann-1",
              title: "Lab Schedule Update",
              body: "Digital Electronics lab starts at 2 PM.",
              scope_type: "section",
              scope_id: "sec-1",
              created_by: "student-1",
              created_at: "2026-10-01T08:00:00Z",
              image_url: "posters/ann-1.png",
            },
          ],
          error: null,
        });
      }
      if (table === "cr_designations") {
        return makeChain({ data: { section_id: "sec-1" }, error: null });
      }
      return makeChain({ data: [], error: null });
    });

    render(
      <MemoryRouter>
        <AnnouncementsFeed />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText("Lab Schedule Update").length).toBeGreaterThan(0);
    });

    expect(screen.getByTestId("poster-image")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Delete" })).toBeTruthy();

    const composeBtn = screen.getByRole("button", { name: /\+ Post to My Section/i });
    fireEvent.click(composeBtn);

    expect(screen.getByLabelText(/Title/i)).toBeTruthy();
    expect(screen.getByLabelText(/Body/i)).toBeTruthy();
    expect(screen.getByRole("button", { name: /Post Note/i })).toBeTruthy();
  });
});
