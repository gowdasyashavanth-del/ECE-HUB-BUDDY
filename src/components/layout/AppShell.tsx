import { useEffect, useRef, useState, type ReactNode } from "react";
import { useAuth } from "../../contexts/AuthContext";
import { ThemeProvider, useTheme } from "../../contexts/ThemeContext";
import { Sidebar } from "./Sidebar";
import { TopBar } from "./TopBar";

// Wraps every authenticated route. Sidebar is a fixed column on
// desktop (md+) and a slide-over drawer on mobile — the one piece of
// deliberate motion in this app, since it's functional (revealing
// navigation) rather than decorative.
//
// ThemeProvider + the data-theme attribute both live here, scoped to
// this one wrapper element. Every color in the app is built from CSS
// variables (see index.css) that only change *inside* an element
// carrying [data-theme] — the login/portal-selection page renders on
// an entirely separate route outside this tree, so it keeps its own
// fixed light look no matter what theme a signed-in user has chosen.
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <AppShellChrome>{children}</AppShellChrome>
    </ThemeProvider>
  );
}

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function AppShellChrome({ children }: { children: ReactNode }) {
  const { profile } = useAuth();
  const { theme } = useTheme();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (!mobileNavOpen) {
      if (wasOpenRef.current) {
        wasOpenRef.current = false;
        menuButtonRef.current?.focus();
      }
      return;
    }

    wasOpenRef.current = true;

    const drawer = drawerRef.current;
    const focusables = drawer
      ? Array.from(drawer.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
      : [];
    if (focusables.length > 0) {
      focusables[0].focus();
    } else {
      drawer?.focus();
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        setMobileNavOpen(false);
        return;
      }

      if (e.key !== "Tab" || !drawer) return;
      const items = Array.from(drawer.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
      if (items.length === 0) {
        e.preventDefault();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || !drawer.contains(document.activeElement))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (document.activeElement === last || !drawer.contains(document.activeElement))) {
        e.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [mobileNavOpen]);

  if (!profile) return null;

  return (
    <div data-theme={theme} className="flex h-screen h-dvh flex-col overflow-x-hidden bg-paper font-body text-ink">
      <TopBar onMenuClick={() => setMobileNavOpen(true)} menuButtonRef={menuButtonRef} />
      <div className="tech-grid-bg flex flex-1 overflow-hidden">
        <aside className="glass-surface-elevated hidden w-60 shrink-0 overflow-y-auto overscroll-contain border-r md:block">
          <Sidebar role={profile.role} />
        </aside>

        {mobileNavOpen && (
          <div className="fixed inset-0 z-40 md:hidden">
            <div
              className="absolute inset-0 bg-black/45"
              onClick={() => setMobileNavOpen(false)}
              aria-hidden="true"
            />
            <div
              ref={drawerRef}
              role="dialog"
              aria-modal="true"
              aria-label="Navigation menu"
              tabIndex={-1}
              className="glass-surface-elevated absolute inset-y-0 left-0 flex w-64 flex-col overflow-y-auto overscroll-contain border-r shadow-xl [-webkit-overflow-scrolling:touch] focus:outline-none"
            >
              <div className="flex items-center justify-between border-b border-line/80 px-3 py-2.5">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-widest text-inkmuted">
                  Menu
                </span>
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(false)}
                  aria-label="Close navigation menu"
                  className="rounded-lg p-1.5 text-inkmuted transition-colors hover:bg-paper/70 hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-copper"
                >
                  <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                    <path d="M5 5L15 15M15 5L5 15" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                  </svg>
                </button>
              </div>
              <div className="flex-1 overflow-y-auto">
                <Sidebar role={profile.role} onNavigate={() => setMobileNavOpen(false)} />
              </div>
            </div>
          </div>
        )}

        <main className="flex-1 overflow-y-auto overflow-x-hidden px-4 py-5 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-6xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
