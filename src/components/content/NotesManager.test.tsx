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

import { NotesManager } from "./NotesManager";

function makeChain(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {};
  const methods = ["select", "eq", "in", "order", "insert", "update", "delete"];
  for (const m of methods) {
    chain[m] = vi.fn(() => chain);
  }
  chain.single = vi.fn(() => Promise.resolve(result));
  chain.then = (resolve: (v: unknown) => void) => Promise.resolve(result).then(resolve);
  return chain;
}

describe("NotesManager", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockStorageFrom.mockReturnValue({
      createSignedUrl: vi.fn().mockResolvedValue({ data: { signedUrl: "https://example.com/n.pdf" }, error: null }),
      upload: vi.fn().mockResolvedValue({ error: null }),
      remove: vi.fn().mockResolvedValue({ error: null }),
    });
  });

  function setupTables(empty = false) {
    mockFrom.mockImplementation((table: string) => {
      if (table === "teacher_assignments") {
        return makeChain({
          data: empty
            ? []
            : [{ section_id: "sec-1", subject_id: "sub-1", sections: { id: "sec-1", name: "A" }, subjects: { id: "sub-1", name: "DSP" } }],
          error: null,
        });
      }
      if (table === "class_teacher_assignments") {
        return makeChain({ data: [], error: null });
      }
      if (table === "sections") {
        return makeChain({ data: empty ? [] : [{ id: "sec-1", name: "A", semesters: { number: 5, programs: { name: "ECE" } } }], error: null });
      }
      if (table === "subjects") {
        return makeChain({ data: empty ? [] : [{ id: "sub-1", name: "DSP" }], error: null });
      }
      if (table === "units") {
        return makeChain({ data: [{ id: "u-1", name: "FFT", subject_id: "sub-1" }], error: null });
      }
      if (table === "note_chapters") {
        return makeChain({ data: [{ id: "c-1", name: "Radix-2 FFT", unit_id: "u-1", subject_id: "sub-1" }], error: null });
      }
      if (table === "notes") {
        return makeChain({
          data: empty
            ? []
            : [
                {
                  id: "n-1",
                  section_id: "sec-1",
                  subject_id: "sub-1",
                  note_chapter_id: "c-1",
                  title: "FFT Lecture PDF",
                  file_path: "notes/fft.pdf",
                  file_size_bytes: 204800,
                  uploaded_by_name: "Prof. Rao",
                  uploaded_by_role: "teacher",
                  created_at: "2026-10-01T10:00:00Z",
                },
              ],
          error: null,
        });
      }
      return makeChain({ data: [], error: null });
    });
  }

  it("renders teacher empty state when no sections are assigned", async () => {
    mockUseAuth.mockReturnValue({
      profile: { id: "teacher-1", email: "t@example.edu", role: "teacher" },
    });
    setupTables(true);

    render(
      <MemoryRouter>
        <NotesManager />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/No sections assigned to you yet/i)).toBeTruthy();
    });
  });

  it("renders teacher notes table with View, Replace, Delete and Add Note form", async () => {
    mockUseAuth.mockReturnValue({
      profile: { id: "teacher-1", email: "t@example.edu", role: "teacher" },
    });
    setupTables(false);

    render(
      <MemoryRouter>
        <NotesManager />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("FFT Lecture PDF")).toBeTruthy();
    });
    expect(screen.getByRole("button", { name: "View" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Replace" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Delete" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /\+ Add Note/i }));
    expect(screen.getByText("New Note")).toBeTruthy();
  });

  it("renders admin notes subtitle and empty-sections message for super_admin", async () => {
    mockUseAuth.mockReturnValue({
      profile: { id: "admin-1", email: "a@example.edu", role: "super_admin" },
    });
    setupTables(true);

    render(
      <MemoryRouter>
        <NotesManager />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/No sections exist yet/i)).toBeTruthy();
    });
    expect(screen.getByText(/Manage PDF notes across every section and subject/i)).toBeTruthy();
  });
});
