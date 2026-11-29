import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

// In-app, full-screen viewer for poster / announcement images.
//
// Why this exists: PosterImage used to wrap the image in
// <a href="blob:…" target="_blank">. A blob: URL is only valid while it is
// not revoked, and it is opened by the browser itself, outside React, so a
// revoked URL surfaced as ERR_FILE_NOT_FOUND. Viewing the image inside the
// app (same document, same <img> that is already on screen) removes the new
// tab entirely and keeps the user on the same page and scroll position.

/**
 * history.state key marking the extra entry pushed while a viewer is open. Its value
 * is the id of the thumbnail instance that owns that entry (a string), so an entry can
 * always be matched to the viewer it belongs to — see PosterThumbnail.
 */
export const VIEWER_HISTORY_KEY = "__posterViewerOpen";

const MIN_ZOOM = 1;
const MAX_ZOOM = 4;
const ZOOM_STEP = 0.5;

const clampZoom = (z: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));

const iconBtn =
  "inline-flex h-10 min-w-[2.5rem] items-center justify-center gap-1 rounded-md bg-white/10 px-3 text-sm font-medium text-white " +
  "hover:bg-white/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:cursor-not-allowed disabled:opacity-40";

type LoadStatus = "loading" | "loaded" | "error";

export function PosterViewer({
  url,
  alt,
  onClose,
  onRetry,
}: {
  url: string;
  alt: string;
  onClose: () => void;
  /**
   * Called by "Try again" after a load error, so the caller can fetch a fresh copy. If it
   * resolves to `false` the refresh failed and the error state is shown again.
   */
  onRetry?: () => void | Promise<unknown>;
}) {
  const [zoom, setZoom] = useState(1);
  const [status, setStatus] = useState<LoadStatus>("loading");
  const [attempt, setAttempt] = useState(0);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  // Keep the latest onClose without re-subscribing the key listener.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // A different image URL (e.g. after a retry produced a fresh blob) starts over.
  useEffect(() => {
    setStatus("loading");
  }, [url]);

  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true });
  }, []);

  // Keyboard handling. Registered on window in the CAPTURE phase so that
  // Escape closes only the viewer and never also reaches a dialog underneath
  // it (e.g. the planner EventDetail modal has its own window Escape handler).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        onCloseRef.current();
        return;
      }
      if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        setZoom((z) => clampZoom(z + ZOOM_STEP));
      } else if (e.key === "-" || e.key === "_") {
        e.preventDefault();
        setZoom((z) => clampZoom(z - ZOOM_STEP));
      } else if (e.key === "0") {
        e.preventDefault();
        setZoom(1);
      } else if (e.key === "Tab") {
        // Keep keyboard focus inside the dialog while it is open.
        const root = dialogRef.current;
        if (!root) return;
        const focusables = Array.from(
          root.querySelectorAll<HTMLElement>('button:not([disabled]), [tabindex="0"]')
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement as HTMLElement | null;
        if (!active || !root.contains(active)) {
          e.preventDefault();
          first.focus({ preventScroll: true });
        } else if (e.shiftKey && active === first) {
          e.preventDefault();
          last.focus({ preventScroll: true });
        } else if (!e.shiftKey && active === last) {
          e.preventDefault();
          first.focus({ preventScroll: true });
        }
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  const zoomIn = useCallback(() => setZoom((z) => clampZoom(z + ZOOM_STEP)), []);
  const zoomOut = useCallback(() => setZoom((z) => clampZoom(z - ZOOM_STEP)), []);
  const zoomReset = useCallback(() => setZoom(1), []);

  const retry = async () => {
    setStatus("loading");
    let refreshed: unknown;
    try {
      refreshed = await onRetry?.();
    } catch {
      refreshed = false;
    }
    if (refreshed === false) {
      // The fresh copy could not be fetched. Don't re-try the old URL (it may be dead and
      // would leave the viewer on "Loading…" forever): show the error with Try again.
      setStatus("error");
      return;
    }
    setAttempt((n) => n + 1);
  };

  const imgStyle =
    zoom === 1
      ? { maxWidth: "100%", maxHeight: "100%", objectFit: "contain" as const }
      : { width: `${zoom * 100}%`, maxWidth: "none", maxHeight: "none", height: "auto", flexShrink: 0 };

  const node = (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={`Image viewer: ${alt}`}
      className="fixed inset-0 z-[70] flex flex-col bg-black/95 text-white"
    >
      <div
        className="flex items-center justify-between gap-2 px-3 pb-2"
        style={{ paddingTop: "max(0.5rem, env(safe-area-inset-top, 0px))" }}
      >
        <p className="min-w-0 flex-1 truncate text-sm text-white/80">{alt}</p>
        <div className="flex shrink-0 items-center gap-1.5">
          <button type="button" className={iconBtn} onClick={zoomOut} disabled={zoom <= MIN_ZOOM} aria-label="Zoom out">
            <span aria-hidden="true">−</span>
          </button>
          <button
            type="button"
            className={`${iconBtn} hidden font-mono text-xs sm:inline-flex`}
            onClick={zoomReset}
            disabled={zoom === 1}
            aria-label="Reset zoom to fit screen"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button type="button" className={iconBtn} onClick={zoomIn} disabled={zoom >= MAX_ZOOM} aria-label="Zoom in">
            <span aria-hidden="true">+</span>
          </button>
          <button
            ref={closeRef}
            type="button"
            className={`${iconBtn} bg-white/20 hover:bg-white/30`}
            onClick={onClose}
            aria-label="Close image viewer"
          >
            <span aria-hidden="true">✕</span>
            <span aria-hidden="true">Close</span>
          </button>
        </div>
      </div>

      <div
        className="relative flex min-h-0 flex-1 overflow-auto overscroll-contain"
        style={{ touchAction: "pan-x pan-y pinch-zoom", paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
        tabIndex={zoom > 1 ? 0 : undefined}
        aria-label={zoom > 1 ? "Zoomed image, scrollable" : undefined}
        onClick={(e) => {
          // Tapping the empty dark area around a fitted image closes the viewer.
          if (e.target === e.currentTarget && zoom === 1) onClose();
        }}
      >
        {status === "loading" && (
          <div role="status" className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-white/70">
            <span className="animate-pulse">Loading image…</span>
          </div>
        )}
        {status === "error" ? (
          <div role="alert" className="m-auto flex flex-col items-center gap-3 px-6 text-center">
            <p className="text-sm text-white/90">This image couldn’t be loaded.</p>
            <button type="button" className={iconBtn} onClick={retry}>
              Try again
            </button>
          </div>
        ) : (
          <img
            key={`${url}|${attempt}`}
            src={url}
            alt={alt}
            draggable={false}
            onLoad={() => setStatus("loaded")}
            onError={() => setStatus("error")}
            onClick={() => setZoom((z) => (z === 1 ? 2 : 1))}
            className={`m-auto select-none ${zoom === 1 ? "cursor-zoom-in" : "cursor-zoom-out"} ${status === "loaded" ? "opacity-100" : "opacity-0"}`}
            style={imgStyle}
          />
        )}
      </div>
    </div>
  );

  return createPortal(node, document.body);
}

/** Id of the viewer that owns the CURRENT history entry, or null if it isn't a viewer entry. */
const currentViewerId = (): string | null => {
  const s = window.history.state as Record<string, unknown> | null;
  const v = s && typeof s === "object" ? s[VIEWER_HISTORY_KEY] : null;
  return typeof v === "string" ? v : null;
};

let viewerSeq = 0;
const nextViewerId = () => `poster-viewer-${++viewerSeq}`;

/**
 * The on-page thumbnail. Clicking it opens PosterViewer in-app (no new tab).
 *
 * Browser/Android Back/Forward — design:
 *  - Opening pushes ONE same-URL history entry tagged with this thumbnail's id.
 *    The entry is pushed from the click handler, not an effect, so React
 *    StrictMode's double-invoked effects cannot push it twice.
 *  - Every close path (button, Escape, backdrop) calls history.back(); the viewer
 *    then closes from the resulting popstate. Back/swipe-back closes it the same way.
 *  - The viewer is shown exactly when the current entry carries THIS thumbnail's id.
 *    So popstate handling never depends on stale state:
 *      * Forward onto the entry left behind by a closed viewer REOPENS that viewer
 *        (the entry means "this viewer is open"), and Back/Esc closes it again.
 *      * An entry owned by some other (or an unmounted) thumbnail is inert: it never
 *        keeps this viewer open and never opens anything. Opening and closing another
 *        poster while sitting on such an entry works normally.
 *  - closeViewer ignores repeat calls until the pending Back lands, so a double
 *    Escape / Close + Escape can't pop two entries and leave the page.
 */
export function PosterThumbnail({
  url,
  alt,
  className,
  maxHeightClass,
  onReload,
  onImageError,
}: {
  url: string;
  alt: string;
  className?: string;
  maxHeightClass: string;
  onReload: () => void | Promise<unknown>;
  onImageError: (failedUrl: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const openRef = useRef(false);
  const closingRef = useRef(false);
  const idRef = useRef<string>("");
  if (!idRef.current) idRef.current = nextViewerId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);

  const openViewer = () => {
    if (openRef.current) return;
    const prev = window.history.state;
    const base = prev && typeof prev === "object" ? (prev as Record<string, unknown>) : {};
    window.history.pushState({ ...base, [VIEWER_HISTORY_KEY]: idRef.current }, "");
    openRef.current = true;
    closingRef.current = false;
    setOpen(true);
  };

  const closeViewer = useCallback(() => {
    if (!openRef.current || closingRef.current) return;
    if (currentViewerId() === idRef.current) {
      closingRef.current = true; // the popstate listener below finishes the close
      window.history.back();
    } else {
      openRef.current = false;
      setOpen(false);
    }
  }, []);

  // Keep the viewer in step with the history entry (Back, Forward, swipe gestures).
  useEffect(() => {
    const onPop = () => {
      closingRef.current = false;
      const owner = currentViewerId();
      if (owner === idRef.current) {
        if (!openRef.current) {
          openRef.current = true;
          setOpen(true);
        }
      } else if (openRef.current) {
        openRef.current = false;
        setOpen(false);
      }
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // If this thumbnail is removed while its viewer is open (list reloaded,
  // sign-out…), don't leave the viewer's history entry as the current one.
  useEffect(
    () => () => {
      if (openRef.current && !closingRef.current && currentViewerId() === idRef.current) window.history.back();
    },
    []
  );

  // Return focus to the thumbnail without scrolling, so the user lands on the
  // same announcement at the same scroll position.
  useEffect(() => {
    if (wasOpen.current && !open) triggerRef.current?.focus({ preventScroll: true });
    wasOpen.current = open;
  }, [open]);

  return (
    <div className="overflow-hidden rounded-md border border-line bg-paper">
      <button
        ref={triggerRef}
        type="button"
        onClick={openViewer}
        aria-label={`View full image: ${alt}`}
        title="Click to view full image"
        className="block w-full cursor-zoom-in"
      >
        <img
          src={url}
          alt={alt}
          loading="lazy"
          onError={() => onImageError(url)}
          className={`${maxHeightClass} w-full object-contain transition hover:opacity-95 ${className ?? ""}`}
        />
      </button>
      {open && <PosterViewer url={url} alt={alt} onClose={closeViewer} onRetry={onReload} />}
    </div>
  );
}
