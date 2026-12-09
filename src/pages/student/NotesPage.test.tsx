import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const { mockUseAuth, mockFrom, mockStorageFrom } = vi.hoisted(() => ({
  mockUseAuth: vi.fn(),
  mockFrom: vi.fn(),
  mockStorageFrom: vi.fn(),
}));

vi.mock("../../contexts/AuthContext", () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock("../../lib/supabaseClient", () => ({
  supabase: {
    from: mockFrom,
    storage: {
      from: mockStorageFrom,
    },
  },
}));

import { NotesPage } from "./NotesPage";

function makeChain(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {};
  const methods = ["select", "eq", "in", "order", "limit", "insert", "update", "delete"];
  for (const m of methods) {
    chain[m] = vi.fn(() => chain);
  }
  chain.maybeSingle = vi.fn(() => Promise.resolve(result));
  chain.single = vi.fn(() => Promise.resolve(result));
  chain.then = (resolve: (v: unknown) => void) => Promise.resolve(result).then(resolve);
  return chain;
}

describe("NotesPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue({
      profile: { id: "student-1", email: "s@example.edu", role: "student" },
    });
    mockStorageFrom.mockReturnValue({
      createSignedUrl: vi.fn().mockResolvedValue({ data: { signedUrl: "https://example.com/note.pdf" }, error: null }),
      upload: vi.fn().mockResolvedValue({ error: null }),
      remove: vi.fn().mockResolvedValue({ error: null }),
    });
  });

  it("renders loading state initially", () => {
    mockFrom.mockImplementation(() => ({
      select: () => ({
        eq: () => ({
          eq: () => ({
            maybeSingle: () => new Promise(() => {}),
          }),
          maybeSingle: () => new Promise(() => {}),
        }),
      }),
    }));

    render(
      <MemoryRouter>
        <NotesPage />
      </MemoryRouter>
    );

    expect(screen.getByText(/Loading notes/i)).toBeTruthy();
  });

  it("renders error state when assignment query fails", async () => {
    mockFrom.mockImplementation(() =>
      makeChain({ data: null, error: { message: "Failed to load section" } })
    );

    render(
      <MemoryRouter>
        <NotesPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Try again/i })).toBeTruthy();
    });
  });

  it("renders unassigned empty state when student has no section", async () => {
    mockFrom.mockImplementation(() => makeChain({ data: null, error: null }));

    render(
      <MemoryRouter>
        <NotesPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/No section assigned yet/i)).toBeTruthy();
    });
  });

  it("renders Subject -> Unit -> Chapter grouping for normal student without CR controls", async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === "student_assignments") {
        return makeChain({
          data: {
            section_id: "sec-1",
            semester_id: "sem-1",
          },
          error: null,
        });
      }
      if (table === "cr_designations") {
        return makeChain({ data: null, error: null });
      }
      if (table === "subjects") {
        return makeChain({
          data: [{ id: "sub-1", name: "Signals and Systems", code: "EC301" }],
          error: null,
        });
      }
      if (table === "units") {
        return makeChain({
          data: [{ id: "unit-1", subject_id: "sub-1", name: "Fourier Analysis", order_number: 1 }],
          error: null,
        });
      }
      if (table === "note_chapters") {
        return makeChain({
          data: [
            {
              id: "chap-1",
              unit_id: "unit-1",
              subject_id: "sub-1",
              topic_id: null,
              name: "Continuous-Time FT",
              display_order: 1,
            },
          ],
          error: null,
        });
      }
      if (table === "notes") {
        return makeChain({
          data: [
            {
              id: "note-1",
              subject_id: "sub-1",
              note_chapter_id: "chap-1",
              title: "Lecture 1 Slides",
              file_path: "notes/lec1.pdf",
              file_size_bytes: 102400,
              uploaded_by_name: "Prof. Rao",
              uploaded_by_role: "teacher",
              created_at: "2026-10-02T10:00:00Z",
            },
          ],
          error: null,
        });
      }
      return makeChain({ data: [], error: null });
    });

    render(
      <MemoryRouter>
        <NotesPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Signals and Systems/i)).toBeTruthy();
    });

    expect(screen.getByText(/Fourier Analysis/i)).toBeTruthy();
    expect(screen.getByText(/Continuous-Time FT/i)).toBeTruthy();
    expect(screen.getByText("Lecture 1 Slides")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /\+ Add Note/i })).toBeNull();
  });

  it("shows CR Add Note, Replace, and Delete controls for designated CR", async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === "student_assignments") {
        return makeChain({
          data: {
            section_id: "sec-1",
            semester_id: "sem-1",
          },
          error: null,
        });
      }
      if (table === "cr_designations") {
        return makeChain({ data: { id: "cr-1" }, error: null });
      }
      if (table === "subjects") {
        return makeChain({
          data: [{ id: "sub-1", name: "Digital Electronics", code: "EC202" }],
          error: null,
        });
      }
      if (table === "units") {
        return makeChain({
          data: [{ id: "unit-1", subject_id: "sub-1", name: "Logic Gates", order_number: 1 }],
          error: null,
        });
      }
      if (table === "note_chapters") {
        return makeChain({
          data: [
            {
              id: "chap-1",
              unit_id: "unit-1",
              subject_id: "sub-1",
              topic_id: null,
              name: "Boolean Algebra",
              display_order: 1,
            },
          ],
          error: null,
        });
      }
      if (table === "notes") {
        return makeChain({
          data: [
            {
              id: "note-1",
              subject_id: "sub-1",
              note_chapter_id: "chap-1",
              title: "K-Map Handout",
              file_path: "notes/kmap.pdf",
              file_size_bytes: 51200,
              uploaded_by_name: "CR Student",
              uploaded_by_role: "student",
              created_at: "2026-10-02T10:00:00Z",
            },
          ],
          error: null,
        });
      }
      return makeChain({ data: [], error: null });
    });

    render(
      <MemoryRouter>
        <NotesPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /\+ Add Note/i })).toBeTruthy();
    });

    expect(screen.getByRole("button", { name: "Replace" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Delete" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /\+ Add Note/i }));
    expect(screen.getByLabelText(/Subject/i)).toBeTruthy();
    expect(screen.getByLabelText(/^Title$/i)).toBeTruthy();
  });
});
