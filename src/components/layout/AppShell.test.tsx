import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const h = vi.hoisted(() => ({
  auth: {
    profile: {
      id: "student-1",
      email: "student@example.edu",
      full_name: "Student One",
      role: "student" as const,
      avatar_url: null,
      xp: 10,
      streak: 1,
      usn: "A1U25BEEC131",
      phone: null,
      created_at: "2026-01-01T00:00:00Z",
    },
    signOut: vi.fn(),
  },
}));

vi.mock("../../contexts/AuthContext", () => ({ useAuth: () => h.auth }));
vi.mock("../../contexts/ClassTeacherContext", () => ({
  useClassTeacher: () => ({ status: "idle", isClassTeacher: false }),
}));
vi.mock("../search/GlobalSearch", () => ({
  GlobalSearch: () => <div data-testid="global-search" />,
}));

import { AppShell } from "./AppShell";

function renderShell() {
  return render(
    <MemoryRouter>
      <AppShell>
        <div>Dashboard Content</div>
      </AppShell>
    </MemoryRouter>
  );
}

describe("AppShell — Mobile navigation drawer accessibility", () => {
  it("opens as a modal dialog, moves focus inside, traps Tab, closes on Escape, and restores trigger focus", () => {
    renderShell();

    const trigger = screen.getByRole("button", { name: "Open navigation menu" });
    fireEvent.click(trigger);

    const dialog = screen.getByRole("dialog", { name: "Navigation menu" });
    expect(dialog.getAttribute("aria-modal")).toBe("true");

    const closeBtn = screen.getByRole("button", { name: "Close navigation menu" });
    expect(document.activeElement).toBe(closeBtn);

    // Shift+Tab from the first focusable element wraps to the last focusable element inside the drawer
    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
    expect(dialog.contains(document.activeElement)).toBe(true);
    expect(document.activeElement).not.toBe(closeBtn);

    // Tab from the last focusable element wraps back to the first focusable element inside the drawer
    fireEvent.keyDown(document, { key: "Tab" });
    expect(document.activeElement).toBe(closeBtn);

    // Escape closes the drawer and restores focus to the menu trigger
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Navigation menu" })).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("restores focus to the menu trigger when closed via the close button", () => {
    renderShell();

    const trigger = screen.getByRole("button", { name: "Open navigation menu" });
    fireEvent.click(trigger);

    const closeBtn = screen.getByRole("button", { name: "Close navigation menu" });
    fireEvent.click(closeBtn);

    expect(screen.queryByRole("dialog", { name: "Navigation menu" })).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
});
