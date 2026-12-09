import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const { mockUseAuth, mockFrom, mockStorageFrom, mockRefreshProfile } = vi.hoisted(() => ({
  mockUseAuth: vi.fn(),
  mockFrom: vi.fn(),
  mockStorageFrom: vi.fn(),
  mockRefreshProfile: vi.fn(),
}));

vi.mock("../contexts/AuthContext", () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock("../lib/supabaseClient", () => ({
  supabase: {
    from: mockFrom,
    storage: {
      from: mockStorageFrom,
    },
  },
}));

vi.mock("../hooks/usePWAInstall", () => ({
  usePWAInstall: () => ({
    isIOS: false,
    isInstalled: false,
    installAvailable: false,
    installApp: vi.fn(),
  }),
}));

vi.mock("../components/account/ChangePasswordSection", () => ({
  ChangePasswordSection: () => <div data-testid="change-password-section" />,
}));

import { ProfilePage } from "./ProfilePage";

function makeChain(result: { data: unknown; error: unknown; count?: number }) {
  const chain: Record<string, unknown> = {};
  const methods = ["select", "eq", "update", "in", "order", "limit"];
  for (const m of methods) {
    chain[m] = vi.fn(() => chain);
  }
  chain.maybeSingle = vi.fn(() => Promise.resolve(result));
  chain.single = vi.fn(() => Promise.resolve(result));
  chain.then = (resolve: (v: unknown) => void) => Promise.resolve(result).then(resolve);
  return chain;
}

describe("ProfilePage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRefreshProfile.mockResolvedValue(undefined);
    mockFrom.mockImplementation(() => makeChain({ data: null, error: null, count: 0 }));
    mockStorageFrom.mockReturnValue({
      upload: vi.fn().mockResolvedValue({ error: null }),
      getPublicUrl: vi.fn().mockReturnValue({ data: { publicUrl: "https://example.com/avatar.png" } }),
    });
  });

  it("renders student profile with USN field and validates invalid USN", async () => {
    mockUseAuth.mockReturnValue({
      profile: {
        id: "student-1",
        email: "s@example.edu",
        role: "student",
        full_name: "Asha Rao",
        phone: "9876543210",
        usn: "1BG23EC001",
        xp: 120,
        streak: 1,
        avatar_url: null,
      },
      refreshProfile: mockRefreshProfile,
    });

    render(
      <MemoryRouter>
        <ProfilePage />
      </MemoryRouter>
    );

    expect((screen.getByLabelText(/Full name/i) as HTMLInputElement).value).toBe("Asha Rao");
    expect((screen.getByLabelText(/USN/i) as HTMLInputElement).value).toBe("1BG23EC001");
    expect(screen.getByText(/1 day/i)).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/USN/i), { target: { value: "bad" } });
    fireEvent.submit(screen.getByRole("button", { name: /Save changes/i }).closest("form")!);

    await waitFor(() => {
      expect(
        screen.getByText(/USN must be 6–15 letters\/numbers \(e\.g\. 1BG23EC001\)\./i)
      ).toBeTruthy();
    });
  });

  it("saves valid student profile updates and shows feedback", async () => {
    mockUseAuth.mockReturnValue({
      profile: {
        id: "student-1",
        email: "s@example.edu",
        role: "student",
        full_name: "Asha Rao",
        phone: "9876543210",
        usn: "1BG23EC001",
        xp: 120,
        streak: 4,
        avatar_url: null,
      },
      refreshProfile: mockRefreshProfile,
    });

    render(
      <MemoryRouter>
        <ProfilePage />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText(/Full name/i), { target: { value: "Asha R" } });
    fireEvent.submit(screen.getByRole("button", { name: /Save changes/i }).closest("form")!);

    await waitFor(() => {
      expect(screen.getByText("Profile updated.")).toBeTruthy();
    });
  });

  it("renders teacher teaching counts and hides student USN field", async () => {
    mockUseAuth.mockReturnValue({
      profile: {
        id: "teacher-1",
        email: "t@example.edu",
        role: "teacher",
        full_name: "Prof. Nair",
        phone: "9876500000",
        usn: null,
        xp: 0,
        streak: 0,
        avatar_url: null,
      },
      refreshProfile: mockRefreshProfile,
    });

    mockFrom.mockImplementation((table: string) => {
      if (table === "teacher_assignments") {
        return makeChain({ data: [{ id: "ta-1" }, { id: "ta-2" }], error: null, count: 2 });
      }
      if (table === "class_teacher_assignments") {
        return makeChain({ data: [{ id: "ct-1" }], error: null, count: 1 });
      }
      return makeChain({ data: null, error: null, count: 0 });
    });

    render(
      <MemoryRouter>
        <ProfilePage />
      </MemoryRouter>
    );

    expect(screen.queryByLabelText(/USN/i)).toBeNull();
    await waitFor(() => {
      expect(screen.getByText(/Subject Assignments:/i)).toBeTruthy();
      expect(screen.getByText(/Class Teacher Sections:/i)).toBeTruthy();
    });
  });
});
