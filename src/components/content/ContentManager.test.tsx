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

import { ContentManager } from "./ContentManager";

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

describe("ContentManager", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockStorageFrom.mockReturnValue({
      createSignedUrl: vi.fn().mockResolvedValue({ data: { signedUrl: "https://example.com/file.pdf" }, error: null }),
    });
  });

  function setupTables() {
    mockFrom.mockImplementation((table: string) => {
      if (table === "teacher_assignments") {
        return makeChain({ data: [{ subject_id: "sub-1", subjects: { id: "sub-1", name: "VLSI" } }], error: null });
      }
      if (table === "subjects") {
        return makeChain({ data: [{ id: "sub-1", name: "VLSI" }], error: null });
      }
      if (table === "units") {
        return makeChain({ data: [{ id: "u-1", name: "CMOS", subject_id: "sub-1" }], error: null });
      }
      if (table === "topics") {
        return makeChain({ data: [{ id: "t-1", name: "Inverter", unit_id: "u-1" }], error: null });
      }
      if (table === "content") {
        return makeChain({
          data: [
            {
              id: "c-1",
              topic_id: "t-1",
              type: "notes",
              title: "CMOS Inverter Slides",
              file_url: null,
              external_url: "https://example.com/slides",
              is_published: true,
            },
          ],
          error: null,
        });
      }
      return makeChain({ data: [], error: null });
    });
  }

  it("renders teacher content without Delete button and opens create form", async () => {
    mockUseAuth.mockReturnValue({
      profile: { id: "teacher-1", email: "t@example.edu", role: "teacher" },
    });
    setupTables();

    render(
      <MemoryRouter>
        <ContentManager />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("CMOS Inverter Slides")).toBeTruthy();
    });
    expect(screen.getByRole("button", { name: "Edit" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /\+ Add Content/i }));
    expect(screen.getByText("New Content")).toBeTruthy();
  });

  it("renders Delete button for super_admin", async () => {
    mockUseAuth.mockReturnValue({
      profile: { id: "admin-1", email: "a@example.edu", role: "super_admin" },
    });
    setupTables();

    render(
      <MemoryRouter>
        <ContentManager />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("CMOS Inverter Slides")).toBeTruthy();
    });
    expect(screen.getByRole("button", { name: "Delete" })).toBeTruthy();
  });
});
