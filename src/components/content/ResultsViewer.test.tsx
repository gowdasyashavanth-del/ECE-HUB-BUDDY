import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const { mockUseAuth, mockFrom } = vi.hoisted(() => ({
  mockUseAuth: vi.fn(),
  mockFrom: vi.fn(),
}));

vi.mock("../../contexts/AuthContext", () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock("../../lib/supabaseClient", () => ({
  supabase: {
    from: mockFrom,
  },
}));

import { ResultsViewer } from "./ResultsViewer";

function makeChain(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {};
  const methods = ["select", "order"];
  for (const m of methods) {
    chain[m] = vi.fn(() => chain);
  }
  chain.then = (resolve: (v: unknown) => void) => Promise.resolve(result).then(resolve);
  return chain;
}

describe("ResultsViewer", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue({
      profile: { id: "teacher-1", email: "t@example.edu", role: "teacher" },
    });
  });

  it("renders loading state initially", () => {
    mockFrom.mockImplementation(() => ({
      select: () => ({
        order: () => new Promise(() => {}),
      }),
    }));

    render(
      <MemoryRouter>
        <ResultsViewer />
      </MemoryRouter>
    );

    expect(screen.getByText(/Loading results/i)).toBeTruthy();
  });

  it("renders empty state when no results exist", async () => {
    mockFrom.mockImplementation(() => makeChain({ data: [], error: null }));

    render(
      <MemoryRouter>
        <ResultsViewer />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/No results yet/i)).toBeTruthy();
    });
  });

  it("renders populated results and filters by debounced student/test search", async () => {
    mockFrom.mockImplementation(() =>
      makeChain({
        data: [
          {
            id: "r-1",
            score: 8,
            total: 10,
            created_at: "2026-10-05T10:00:00Z",
            users: { full_name: "Sneha R", email: "sneha@example.edu" },
            tests: { title: "Op-Amp Quiz", subjects: { name: "Analog Circuits" } },
          },
          {
            id: "r-2",
            score: 6,
            total: 10,
            created_at: "2026-10-05T10:00:00Z",
            users: { full_name: "Arjun M", email: "arjun@example.edu" },
            tests: { title: "CMOS Quiz", subjects: { name: "VLSI" } },
          },
        ],
        error: null,
      })
    );

    render(
      <MemoryRouter>
        <ResultsViewer />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Sneha R")).toBeTruthy();
    });
    expect(screen.getByText("Arjun M")).toBeTruthy();
    expect(screen.getByText("8/10 (80%)")).toBeTruthy();

    fireEvent.change(screen.getByPlaceholderText(/Search by student or test/i), {
      target: { value: "Sneha" },
    });

    await waitFor(() => {
      expect(screen.queryByText("Arjun M")).toBeNull();
    });
    expect(screen.getByText("Sneha R")).toBeTruthy();
  });
});
