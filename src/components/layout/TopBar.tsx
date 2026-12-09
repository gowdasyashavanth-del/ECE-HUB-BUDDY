import type { RefObject } from "react";
import { useAuth } from "../../contexts/AuthContext";
import type { UserRole } from "../../lib/types";
import { Logo } from "../branding/Logo";
import { ThemeSwitcher } from "./ThemeSwitcher";
import { GlobalSearch } from "../search/GlobalSearch";

const ROLE_LABEL: Record<UserRole, string> = {
  student: "Student",
  teacher: "Teacher",
  super_admin: "Super Admin",
};

export function TopBar({
  onMenuClick,
  menuButtonRef,
}: {
  onMenuClick: () => void;
  menuButtonRef?: RefObject<HTMLButtonElement>;
}) {
  const { profile, signOut } = useAuth();

  return (
    <header className="glass-surface-elevated z-20 flex h-14 shrink-0 items-center justify-between gap-2 border-b px-3 sm:px-4">
      <div className="flex min-w-0 items-center gap-2 sm:gap-3">
        <button
          ref={menuButtonRef}
          onClick={onMenuClick}
          className="rounded-lg p-2 text-ink hover:bg-paper/70 md:hidden focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-copper"
          aria-label="Open navigation menu"
        >
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path d="M3 5H17M3 10H17M3 15H17" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </button>
        <Logo compact />
      </div>

      {profile && (
        <div className="flex min-w-0 flex-1 items-center justify-end gap-2 md:justify-center">
          <GlobalSearch />
        </div>
      )}

      {profile && (
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <ThemeSwitcher />
          <div className="hidden text-right sm:block">
            <p className="max-w-[140px] truncate font-body text-sm font-medium text-ink">{profile.full_name || profile.email}</p>
            <p className="font-mono text-[10px] uppercase tracking-wider text-inkmuted">
              {ROLE_LABEL[profile.role]}
            </p>
          </div>
          {profile.avatar_url ? (
            <img
              src={profile.avatar_url}
              alt=""
              className="h-8 w-8 rounded-full border border-line object-cover"
            />
          ) : (
            <div className="flex h-8 w-8 items-center justify-center rounded-full border border-copper/30 bg-copper-light font-display text-sm font-semibold text-copper-dark">
              {(profile.full_name || profile.email).charAt(0).toUpperCase()}
            </div>
          )}
          <button
            onClick={signOut}
            className="rounded-lg border border-line bg-panel/60 px-2.5 py-1.5 font-body text-xs font-medium text-inkmuted transition-colors hover:border-copper hover:text-copper sm:px-3 sm:text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-copper"
          >
            Sign out
          </button>
        </div>
      )}
    </header>
  );
}
