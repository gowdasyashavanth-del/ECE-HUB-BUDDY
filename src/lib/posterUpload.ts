import React, { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "./supabaseClient";
import { PosterThumbnail } from "../components/PosterViewer";

export const POSTERS_BUCKET = "posters";
export const MAX_POSTER_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
export const ALLOWED_POSTER_MIME_TYPES = ["image/png", "image/jpeg", "image/webp"];

// In-memory cache for downloaded poster Blob URLs: path -> { blobUrl, createdAt }
const objectUrlCache = new Map<string, { blobUrl: string; createdAt: number }>();
// Downloads currently running, so concurrent requests for one path share a single
// download and a single Blob URL (a second createObjectURL would orphan the first).
const inFlight = new Map<string, Promise<string | null>>();
// Bumped every time the cache is emptied; lets an in-flight download notice that
// it started before a sign-out / account switch and must not be cached.
let cacheGeneration = 0;
/**
 * What changed in the cache:
 *  - "cleared":  every cached Blob URL was revoked (sign-out, account switch, USER_UPDATED).
 *                Mounted posters must drop their URL and resolve a fresh one.
 *  - "replaced": one poster's URL was swapped for a fresh, already-valid one (successful
 *                refresh). Mounted posters just adopt it in place — no loading state, no
 *                unmounting, so an open viewer inside a thumbnail is left alone.
 */
export type PosterCacheEvent = { type: "cleared" } | { type: "replaced"; path: string; blobUrl: string };
const cacheListeners = new Set<(event: PosterCacheEvent) => void>();

function notifyCacheListeners(event: PosterCacheEvent): void {
  for (const listener of Array.from(cacheListeners)) {
    try {
      listener(event);
    } catch {
      // a misbehaving subscriber must not stop the others
    }
  }
}

/**
 * Subscribe to cache changes (see PosterCacheEvent). Mounted poster components use this
 * to drop a revoked URL and fetch a fresh one, or to adopt a refreshed URL in place,
 * instead of continuing to render / open a dead blob: URL.
 */
export function subscribePosterCache(listener: (event: PosterCacheEvent) => void): () => void {
  cacheListeners.add(listener);
  return () => {
    cacheListeners.delete(listener);
  };
}

/**
 * Clears the in-memory poster cache and revokes all active browser Blob URLs.
 * Call this on logout or account switch to prevent cached private posters from persisting.
 * Mounted poster components are notified so they re-resolve rather than keep a revoked URL.
 */
export function clearPosterCache(): void {
  for (const entry of objectUrlCache.values()) {
    try {
      URL.revokeObjectURL(entry.blobUrl);
    } catch {
      // ignore revocation errors
    }
  }
  objectUrlCache.clear();
  inFlight.clear();
  cacheGeneration += 1;
  notifyCacheListeners({ type: "cleared" });
}

/**
 * Downloads a fresh copy of one poster and swaps it into the cache. Mounted poster
 * components adopt the new URL in place (a "replaced" event: no unmount, no flash of
 * "loading"), and the previous Blob URL is revoked only after the swap. Used when an image
 * fails to display. Resolves false if no fresh copy could be obtained.
 */
export async function refreshPosterCacheEntry(pathOrUrl: string | null | undefined): Promise<boolean> {
  const path = extractPosterStoragePath(pathOrUrl);
  if (!path || !supabase) return false;
  const generation = cacheGeneration;
  try {
    const { data, error } = await supabase.storage.from(POSTERS_BUCKET).download(path);
    if (error || !data || generation !== cacheGeneration) return false;
    const previous = objectUrlCache.get(path);
    const blobUrl = URL.createObjectURL(data);
    objectUrlCache.set(path, { blobUrl, createdAt: Date.now() });
    notifyCacheListeners({ type: "replaced", path, blobUrl });
    if (previous) {
      try {
        URL.revokeObjectURL(previous.blobUrl);
      } catch {
        // ignore revocation errors
      }
    }
    return true;
  } catch {
    return false;
  }
}

// Clear the cache when the cached posters could belong to someone else or the
// account changed: on SIGNED_OUT, on USER_UPDATED, and when the signed-in user id
// changes (account switch without an explicit sign-out).
//
// Deliberately NOT cleared: repeated SIGNED_IN events for the same user. This used
// to clear on every SIGNED_IN, but supabase-js emits SIGNED_IN again for the
// already-signed-in user whenever the tab becomes visible after being hidden (it
// re-validates the session on `visibilitychange`), e.g. when returning from another
// tab or app. That revoked Blob URLs that mounted components were still holding, so
// the next open of the same image hit a revoked blob: URL (ERR_FILE_NOT_FOUND).
let cacheOwnerId: string | null = null;
if (typeof window !== "undefined" && supabase) {
  supabase.auth.onAuthStateChange((event, session) => {
    if (event === "SIGNED_OUT") {
      cacheOwnerId = null;
      clearPosterCache();
      return;
    }
    const userId = session?.user?.id ?? null;
    if (event === "USER_UPDATED") {
      clearPosterCache();
      if (userId) cacheOwnerId = userId;
      return;
    }
    if (!userId) return;
    if (cacheOwnerId && cacheOwnerId !== userId) {
      clearPosterCache(); // account switched without an explicit sign-out
    }
    cacheOwnerId = userId;
  });
}

/**
 * Validates poster image file format and size limits.
 * Returns null if valid, or an error string if invalid.
 */
export function validatePosterFile(file: File): string | null {
  if (!ALLOWED_POSTER_MIME_TYPES.includes(file.type)) {
    return "Only PNG, JPEG, and WebP images are allowed.";
  }
  if (file.size > MAX_POSTER_SIZE_BYTES) {
    return `Poster image must be 5 MB or smaller (selected file is ${(file.size / (1024 * 1024)).toFixed(1)} MB).`;
  }
  return null;
}

/**
 * Sanitizes the filename by removing non-alphanumeric characters.
 */
export function sanitizePosterFilename(name: string): string {
  const parts = name.split(".");
  const ext = parts.length > 1 ? parts.pop()! : "";
  const base = parts.join(".");
  const cleanBase = base.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 50);
  const cleanExt = ext.replace(/[^a-zA-Z0-9]/g, "").toLowerCase();
  return cleanExt ? `${cleanBase}.${cleanExt}` : cleanBase || "poster";
}

/**
 * Uploads a poster image to the dedicated 'posters' Supabase bucket.
 * The path is scoped under the user's ID:
 * - General / planner / admin: `${userId}/${folder}/${uuid}-${filename}`
 * - Section-scoped announcements (CRs): `${userId}/${folder}/${sectionId}/${uuid}-${filename}`
 *
 * Persists and returns the stable relative storage path (not a temporary signed URL).
 */
export async function uploadPoster({
  file,
  userId,
  folder,
  sectionId,
}: {
  file: File;
  userId: string;
  folder: "planner" | "announcements";
  sectionId?: string | null;
}): Promise<{ path: string; url: string; error: null } | { path: null; url: null; error: string }> {
  if (!supabase) {
    return { path: null, url: null, error: "Database not connected." };
  }

  const validationError = validatePosterFile(file);
  if (validationError) {
    return { path: null, url: null, error: validationError };
  }

  const safeName = sanitizePosterFilename(file.name);
  const uniqueId = typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2);
  const path = sectionId
    ? `${userId}/${folder}/${sectionId}/${uniqueId}-${safeName}`
    : `${userId}/${folder}/${uniqueId}-${safeName}`;

  const { error: uploadError } = await supabase.storage
    .from(POSTERS_BUCKET)
    .upload(path, file, {
      contentType: file.type,
      upsert: false,
    });

  if (uploadError) {
    return { path: null, url: null, error: `Upload failed: ${uploadError.message}` };
  }

  // Return the stable relative storage path. Both `path` and `url` point to this stable path
  // so existing code that saves `res.url` or `res.path` persists the correct stable path.
  return { path, url: path, error: null };
}

const POSTER_PATH_REGEX = /^[0-9a-zA-Z_-]+\/(planner|announcements)(\/[0-9a-zA-Z_-]+)?\/[^/\s]+$/;

/**
 * Extracts the storage object path inside the posters bucket from either:
 * - A relative storage path (e.g. `userId/planner/uuid-filename.png`)
 * - A full public URL
 * - A full signed URL
 * - An authenticated storage URL
 *
 * Only returns paths that match the valid private posters path structure.
 * Unsupported external URLs or invalid paths return null.
 */
export function extractPosterStoragePath(urlOrPath: string | null | undefined): string | null {
  if (!urlOrPath) return null;
  const clean = urlOrPath.trim();
  if (!clean) return null;

  // If already a relative storage path (doesn't start with http:// or https://)
  if (!clean.startsWith("http://") && !clean.startsWith("https://")) {
    const withoutPrefix = clean.replace(/^\/+/, "").replace(/^posters\//, "");
    const cleanPath = withoutPrefix.split("?")[0].split("#")[0] || "";
    return POSTER_PATH_REGEX.test(cleanPath) ? cleanPath : null;
  }

  try {
    const parsed = new URL(clean);
    const prefixes = [
      `/storage/v1/object/public/${POSTERS_BUCKET}/`,
      `/storage/v1/object/sign/${POSTERS_BUCKET}/`,
      `/storage/v1/object/authenticated/${POSTERS_BUCKET}/`,
      `/storage/v1/object/${POSTERS_BUCKET}/`,
    ];
    for (const marker of prefixes) {
      const idx = parsed.pathname.indexOf(marker);
      if (idx !== -1) {
        const decoded = decodeURIComponent(parsed.pathname.slice(idx + marker.length));
        const cleanPath = decoded.split("?")[0].split("#")[0] || "";
        return POSTER_PATH_REGEX.test(cleanPath) ? cleanPath : null;
      }
    }
    const segments = parsed.pathname.split("/").filter(Boolean);
    const bucketIdx = segments.indexOf(POSTERS_BUCKET);
    if (bucketIdx !== -1 && bucketIdx < segments.length - 1) {
      const decoded = decodeURIComponent(segments.slice(bucketIdx + 1).join("/"));
      const cleanPath = decoded.split("?")[0].split("#")[0] || "";
      return POSTER_PATH_REGEX.test(cleanPath) ? cleanPath : null;
    }
    return null;
  } catch {
    if (clean.includes(`${POSTERS_BUCKET}/`)) {
      const part = clean.split(`${POSTERS_BUCKET}/`)[1] || "";
      const cleanPath = part.split("?")[0].split("#")[0] || "";
      return POSTER_PATH_REGEX.test(cleanPath) ? cleanPath : null;
    }
    return null;
  }
}

/**
 * Fetches poster bytes through the authenticated Supabase client and creates
 * a local browser Blob URL. Does NOT rely on unauthenticated bearer links
 * or render unsupported external URLs directly.
 */
export async function getPosterAuthenticatedUrl(pathOrUrl: string | null | undefined): Promise<string | null> {
  if (!pathOrUrl || !supabase) return null;
  if (pathOrUrl.startsWith("blob:") || pathOrUrl.startsWith("data:")) {
    return pathOrUrl;
  }

  const clean = pathOrUrl.trim();
  const path = extractPosterStoragePath(clean);
  if (!path) return null;

  const cached = objectUrlCache.get(path);
  if (cached) {
    return cached.blobUrl;
  }

  const pending = inFlight.get(path);
  if (pending) return pending;

  const generation = cacheGeneration;
  const task = (async (): Promise<string | null> => {
    try {
      const { data, error } = await supabase!.storage.from(POSTERS_BUCKET).download(path);
      if (error || !data) {
        return null;
      }
      // The cache was cleared (sign-out / account switch) while this download was
      // running: this result may belong to the previous session, so don't cache it.
      if (generation !== cacheGeneration) return null;
      const existing = objectUrlCache.get(path);
      if (existing) return existing.blobUrl;
      const blobUrl = URL.createObjectURL(data);
      objectUrlCache.set(path, { blobUrl, createdAt: Date.now() });
      return blobUrl;
    } catch {
      return null;
    }
  })();
  inFlight.set(path, task);
  void task.then(() => {
    if (inFlight.get(path) === task) inFlight.delete(path);
  });
  return task;
}

/**
 * Custom React hook that resolves and caches an authenticated Blob URL for a private poster.
 *
 * The returned `url` is only ever a URL that was valid when it was set. If the cache
 * is cleared (sign-out / account switch) or an entry is evicted, the hook drops the
 * now-revoked URL and resolves a fresh one rather than keeping it in state.
 */
export function usePosterUrl(pathOrUrl: string | null | undefined): {
  url: string | null;
  loading: boolean;
  error: boolean;
  /** Download a fresh copy of this poster and swap it in. Resolves false if that failed. */
  reload: () => Promise<boolean>;
  /** Report that the <img> for `failedUrl` failed to display. Retries once automatically. */
  reportImageError: (failedUrl: string) => void;
} {
  const [url, setUrl] = useState<string | null>(() => {
    if (!pathOrUrl) return null;
    if (pathOrUrl.startsWith("blob:") || pathOrUrl.startsWith("data:")) return pathOrUrl;
    const clean = pathOrUrl.trim();
    const path = extractPosterStoragePath(clean);
    if (!path) return null;
    const cached = objectUrlCache.get(path);
    return cached ? cached.blobUrl : null;
  });
  const [loading, setLoading] = useState<boolean>(() => {
    if (!pathOrUrl) return false;
    if (pathOrUrl.startsWith("blob:") || pathOrUrl.startsWith("data:")) return false;
    const clean = pathOrUrl.trim();
    const path = extractPosterStoragePath(clean);
    if (!path) return false;
    return !objectUrlCache.has(path);
  });
  const [error, setError] = useState(false);
  // Bumped when the shared cache is CLEARED, so the effect below re-resolves.
  const [cacheVersion, setCacheVersion] = useState(0);
  const autoRetries = useRef(0);

  useEffect(() => {
    const myPath = extractPosterStoragePath(pathOrUrl);
    return subscribePosterCache((event) => {
      if (event.type === "cleared") {
        // Revoked: drop it and resolve again (the effect below).
        setCacheVersion((v) => v + 1);
      } else if (myPath && event.path === myPath) {
        // Refreshed: the new URL is already valid and cached. Swap it in place; do NOT
        // go through the loading state, which would unmount the thumbnail and any open viewer.
        setUrl(event.blobUrl);
        setLoading(false);
        setError(false);
      }
    });
  }, [pathOrUrl]);

  useEffect(() => {
    autoRetries.current = 0;
  }, [pathOrUrl]);

  useEffect(() => {
    if (!pathOrUrl) {
      setUrl(null);
      setLoading(false);
      setError(false);
      return;
    }
    if (pathOrUrl.startsWith("blob:") || pathOrUrl.startsWith("data:")) {
      setUrl(pathOrUrl);
      setLoading(false);
      setError(false);
      return;
    }

    const clean = pathOrUrl.trim();
    const path = extractPosterStoragePath(clean);
    if (!path) {
      setUrl(null);
      setLoading(false);
      setError(true);
      return;
    }

    const cached = objectUrlCache.get(path);
    if (cached) {
      setUrl(cached.blobUrl);
      setLoading(false);
      setError(false);
      return;
    }

    let cancelled = false;
    // Not cached (never loaded, or revoked): never keep showing a URL that may be dead.
    setUrl(null);
    setError(false);
    setLoading(true);
    getPosterAuthenticatedUrl(path).then((blobUrl) => {
      if (cancelled) return;
      setLoading(false);
      if (blobUrl) {
        setUrl(blobUrl);
        setError(false);
      } else {
        setUrl(null);
        setError(true);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [pathOrUrl, cacheVersion]);

  const reload = useCallback(() => refreshPosterCacheEntry(pathOrUrl), [pathOrUrl]);

  const reportImageError = useCallback(
    (failedUrl: string) => {
      if (!pathOrUrl) return;
      const path = extractPosterStoragePath(pathOrUrl);
      if (!path) return; // local blob:/data: previews have nothing to re-download
      // If the failing URL is no longer the cached one, a re-resolve is already under way.
      if (objectUrlCache.get(path)?.blobUrl !== failedUrl) return;
      const giveUp = () => {
        setUrl(null);
        setError(true);
      };
      if (autoRetries.current < 1) {
        autoRetries.current += 1;
        void refreshPosterCacheEntry(path).then((ok) => {
          if (!ok) giveUp();
        });
      } else {
        giveUp();
      }
    },
    [pathOrUrl]
  );

  return { url, loading, error, reload, reportImageError };
}

/**
 * Reusable poster image component for private posters.
 * Resolves an authenticated Blob URL on mount; clicking the image opens it in the
 * in-app full-screen viewer (see components/PosterViewer.tsx) rather than a new tab.
 */
export function PosterImage({
  src,
  alt,
  className,
  maxHeightClass = "max-h-60",
}: {
  src: string | null | undefined;
  alt: string;
  className?: string;
  maxHeightClass?: string;
}): React.ReactElement | null {
  const { url, loading, error, reload, reportImageError } = usePosterUrl(src);

  if (!src || error) return null;
  if (loading && !url) {
    return React.createElement(
      "div",
      {
        className: `flex items-center justify-center bg-paper text-inkmuted text-xs ${maxHeightClass} w-full rounded-md border border-line py-8`,
      },
      React.createElement("span", { className: "animate-pulse" }, "Loading image…")
    );
  }
  if (!url) return null;

  return React.createElement(PosterThumbnail, {
    url,
    alt,
    className,
    maxHeightClass,
    onReload: reload,
    onImageError: reportImageError,
  });
}

/**
 * Safely removes a poster from the posters storage bucket if it belongs to it.
 * Errors are swallowed so failures don't block subsequent operations.
 */
export async function deletePoster(pathOrUrl: string | null | undefined): Promise<void> {
  if (!pathOrUrl || !supabase) return;
  const path = extractPosterStoragePath(pathOrUrl);
  if (!path) return;

  try {
    await supabase.storage.from(POSTERS_BUCKET).remove([path]);
  } catch (err) {
    console.warn("Failed to delete poster from storage:", err);
  }
}
