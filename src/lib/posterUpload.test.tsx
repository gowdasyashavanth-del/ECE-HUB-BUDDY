import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type DownloadResult = { data: Blob | null; error: { message: string } | null };

const h = vi.hoisted(() => ({
  authCb: null as null | ((event: string, session: unknown) => void),
  download: null as null | ((path: string) => Promise<DownloadResult>),
}));

vi.mock("./supabaseClient", () => ({
  supabase: {
    auth: {
      onAuthStateChange: (cb: (event: string, session: unknown) => void) => {
        h.authCb = cb;
        return { data: { subscription: { unsubscribe() {} } } };
      },
    },
    storage: { from: () => ({ download: (p: string) => h.download!(p) }) },
  },
}));

import {
  PosterImage,
  clearPosterCache,
  extractPosterStoragePath,
  getPosterAuthenticatedUrl,
  refreshPosterCacheEntry,
  subscribePosterCache,
  type PosterCacheEvent,
} from "./posterUpload";

const P1 = "user-1/announcements/aaa-poster-one.png";
const P2 = "user-1/announcements/bbb-poster-two.png";

let seq = 0;
let revoked: string[] = [];
let downloads: string[] = [];

const ok = (): Promise<DownloadResult> => Promise.resolve({ data: new Blob(["x"], { type: "image/png" }), error: null });
const session = (id: string) => ({ user: { id } });
const emit = (event: string, userId: string | null) =>
  act(() => {
    h.authCb!(event, userId ? session(userId) : null);
  });

beforeEach(() => {
  seq = 0;
  revoked = [];
  downloads = [];
  Object.defineProperty(URL, "createObjectURL", { configurable: true, writable: true, value: () => `blob:test/${++seq}` });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, writable: true, value: (u: string) => void revoked.push(u) });
  h.download = (p) => {
    downloads.push(p);
    return ok();
  };
});

afterEach(() => {
  cleanup(); // unmount before clearing so mounted components don't re-download
  // reset module-level cache + owner between tests
  act(() => {
    h.authCb!("SIGNED_OUT", null);
  });
  clearPosterCache();
});

// Render, then flush the (mocked) download so state updates happen inside act().
const mount = async (ui: React.ReactElement) => {
  let result!: ReturnType<typeof render>;
  await act(async () => {
    result = render(ui);
  });
  return result;
};

describe("poster Blob URL cache lifecycle", () => {
  it("does NOT clear the cache for repeated SIGNED_IN events from the same user (the tab-refocus bug)", async () => {
    await emit("SIGNED_IN", "u1");
    const first = await getPosterAuthenticatedUrl(P1);
    expect(first).toBe("blob:test/1");

    await emit("SIGNED_IN", "u1"); // supabase-js re-emits this on tab visibility change
    await emit("SIGNED_IN", "u1");
    await emit("TOKEN_REFRESHED", "u1");

    expect(revoked).toEqual([]);
    expect(await getPosterAuthenticatedUrl(P1)).toBe(first);
    expect(downloads).toEqual([P1]);
  });

  it("clears the cache on USER_UPDATED, even for the same user", async () => {
    await emit("SIGNED_IN", "u1");
    const first = await getPosterAuthenticatedUrl(P1);
    await emit("USER_UPDATED", "u1");
    expect(revoked).toEqual([first]);
    const second = await getPosterAuthenticatedUrl(P1);
    expect(second).not.toBe(first);
    expect(downloads).toEqual([P1, P1]);
  });

  it("clears the cache on USER_UPDATED even when the event carries no session", async () => {
    await emit("SIGNED_IN", "u1");
    const first = await getPosterAuthenticatedUrl(P1);
    await emit("USER_UPDATED", null);
    expect(revoked).toEqual([first]);
  });

  it("revokes and clears everything on SIGNED_OUT", async () => {
    await emit("SIGNED_IN", "u1");
    const first = await getPosterAuthenticatedUrl(P1);
    await emit("SIGNED_OUT", null);
    expect(revoked).toEqual([first]);
    const second = await getPosterAuthenticatedUrl(P1);
    expect(second).not.toBe(first);
    expect(downloads).toEqual([P1, P1]);
  });

  it("revokes and clears when the signed-in user id changes without a sign-out", async () => {
    await emit("SIGNED_IN", "u1");
    const first = await getPosterAuthenticatedUrl(P1);
    await emit("SIGNED_IN", "u2");
    expect(revoked).toEqual([first]);
    const second = await getPosterAuthenticatedUrl(P1);
    expect(second).not.toBe(first);
    expect(downloads).toEqual([P1, P1]);
    await emit("SIGNED_IN", "u2"); // and a repeat for the NEW user does not clear again
    expect(revoked).toEqual([first]);
  });

  it("does not clear anything on the very first SIGNED_IN of a session", async () => {
    await emit("SIGNED_IN", "u1");
    expect(revoked).toEqual([]);
  });

  it("shares one download and one Blob URL between concurrent requests for the same poster", async () => {
    let release!: () => void;
    h.download = (p) => {
      downloads.push(p);
      return new Promise((resolve) => {
        release = () => resolve({ data: new Blob(["x"]), error: null });
      });
    };
    const a = getPosterAuthenticatedUrl(P1);
    const b = getPosterAuthenticatedUrl(P1);
    release();
    expect(await a).toBe(await b);
    expect(downloads).toHaveLength(1);
    expect(seq).toBe(1);
  });

  it("does not cache a download that finishes after the cache was cleared (sign-out mid-download)", async () => {
    let release!: () => void;
    h.download = (p) => {
      downloads.push(p);
      return new Promise((resolve) => {
        release = () => resolve({ data: new Blob(["x"]), error: null });
      });
    };
    await emit("SIGNED_IN", "u1");
    const pending = getPosterAuthenticatedUrl(P1);
    await emit("SIGNED_OUT", null);
    release();
    expect(await pending).toBeNull();
    expect(seq).toBe(0); // no Blob URL was ever created for the stale result
  });

  it("returns null without downloading for invalid paths, and passes local blob:/data: previews through", async () => {
    expect(await getPosterAuthenticatedUrl("https://example.com/x.png")).toBeNull();
    expect(await getPosterAuthenticatedUrl("blob:http://localhost/abc")).toBe("blob:http://localhost/abc");
    expect(await getPosterAuthenticatedUrl("data:image/png;base64,AAAA")).toBe("data:image/png;base64,AAAA");
    expect(downloads).toEqual([]);
  });

  it("returns null when the download fails", async () => {
    h.download = async () => ({ data: null, error: { message: "Object not found" } });
    expect(await getPosterAuthenticatedUrl(P1)).toBeNull();
  });

  it("refresh swaps in a new URL and revokes only the old one", async () => {
    const first = await getPosterAuthenticatedUrl(P1);
    const other = await getPosterAuthenticatedUrl(P2);
    expect(await refreshPosterCacheEntry(P1)).toBe(true);
    expect(revoked).toEqual([first]);
    expect(await getPosterAuthenticatedUrl(P1)).not.toBe(first);
    expect(await getPosterAuthenticatedUrl(P2)).toBe(other);
  });

  it("notifies subscribers precisely: 'replaced' for a successful refresh, 'cleared' for a clear, nothing for a failed refresh", async () => {
    await emit("SIGNED_IN", "u1");
    const first = await getPosterAuthenticatedUrl(P1);
    const events: PosterCacheEvent[] = [];
    const unsubscribe = subscribePosterCache((e) => events.push(e));

    // failed refresh: nothing changes, nobody is notified, the old URL is kept and not revoked
    h.download = async () => ({ data: null, error: { message: "boom" } });
    expect(await refreshPosterCacheEntry(P1)).toBe(false);
    expect(events).toEqual([]);
    expect(revoked).toEqual([]);
    expect(await getPosterAuthenticatedUrl(P1)).toBe(first);

    // successful refresh: one 'replaced' event carrying the new, valid URL
    h.download = (p) => {
      downloads.push(p);
      return ok();
    };
    expect(await refreshPosterCacheEntry(P1)).toBe(true);
    expect(events).toEqual([{ type: "replaced", path: P1, blobUrl: "blob:test/2" }]);
    expect(revoked).toEqual([first]);

    // a clear: one 'cleared' event
    await emit("SIGNED_OUT", null);
    expect(events[events.length - 1]).toEqual({ type: "cleared" });
    expect(events).toHaveLength(2);

    unsubscribe();
    await emit("SIGNED_IN", "u2");
    await getPosterAuthenticatedUrl(P1);
    await emit("USER_UPDATED", "u2");
    expect(events).toHaveLength(2); // unsubscribed: no further events
  });

  it("does not store a refreshed copy if the cache was cleared while the refresh was downloading", async () => {
    await emit("SIGNED_IN", "u1");
    await getPosterAuthenticatedUrl(P1);
    let release!: () => void;
    h.download = (p) => {
      downloads.push(p);
      return new Promise((resolve) => {
        release = () => resolve({ data: new Blob(["x"]), error: null });
      });
    };
    const pending = refreshPosterCacheEntry(P1);
    await emit("SIGNED_OUT", null);
    release();
    expect(await pending).toBe(false);
    expect(seq).toBe(1); // no second Blob URL was created for the stale result
  });

  it("still extracts the storage path from relative paths and signed URLs", () => {
    expect(extractPosterStoragePath(P1)).toBe(P1);
    expect(extractPosterStoragePath(`https://x.supabase.co/storage/v1/object/sign/posters/${P1}?token=t`)).toBe(P1);
    expect(extractPosterStoragePath("https://evil.example/poster.png")).toBeNull();
  });
});

describe("PosterImage with the cache", () => {
  const thumb = () => screen.getByRole("img", { name: "Poster One" }) as HTMLImageElement;

  it("shows a loading state, then the image", async () => {
    let release!: () => void;
    h.download = (p) => {
      downloads.push(p);
      return new Promise((resolve) => {
        release = () => resolve({ data: new Blob(["x"]), error: null });
      });
    };
    await mount(<PosterImage src={P1} alt="Poster One" />);
    expect(screen.getByText("Loading image…")).toBeTruthy();
    await act(async () => release());
    await waitFor(() => expect(thumb().src).toBe("blob:test/1"));
    expect(screen.queryByText("Loading image…")).toBeNull();
  });

  it("renders nothing when the image is missing", async () => {
    h.download = async () => ({ data: null, error: { message: "Object not found" } });
    const { container } = await mount(<PosterImage src={P1} alt="Poster One" />);
    await waitFor(() => expect(container.innerHTML).toBe(""));
  });

  it("renders nothing when there is no src, and no download is attempted", async () => {
    const { container } = await mount(<PosterImage src={null} alt="none" />);
    expect(container.innerHTML).toBe("");
    expect(downloads).toEqual([]);
  });

  it("keeps the same, still-valid URL when SIGNED_IN fires again for the same user while mounted", async () => {
    await emit("SIGNED_IN", "u1");
    await mount(<PosterImage src={P1} alt="Poster One" />);
    await waitFor(() => expect(thumb().src).toBe("blob:test/1"));

    await emit("SIGNED_IN", "u1");

    expect(thumb().src).toBe("blob:test/1");
    expect(revoked).toEqual([]);
    expect(downloads).toHaveLength(1);
  });

  it("drops a revoked URL and re-resolves a fresh one when the cache is cleared while mounted", async () => {
    await emit("SIGNED_IN", "u1");
    await mount(<PosterImage src={P1} alt="Poster One" />);
    await waitFor(() => expect(thumb().src).toBe("blob:test/1"));

    // account switch clears + revokes the cache while this component is mounted
    await emit("SIGNED_IN", "u2");

    expect(revoked).toContain("blob:test/1");
    await waitFor(() => expect(thumb().src).toBe("blob:test/2"));
    expect(revoked).not.toContain(thumb().src);
    expect(downloads).toHaveLength(2);
  });

  it("drops a revoked URL and re-resolves a fresh one on USER_UPDATED while mounted", async () => {
    await emit("SIGNED_IN", "u1");
    await mount(<PosterImage src={P1} alt="Poster One" />);
    await waitFor(() => expect(thumb().src).toBe("blob:test/1"));

    await emit("USER_UPDATED", "u1");

    expect(revoked).toContain("blob:test/1");
    await waitFor(() => expect(thumb().src).toBe("blob:test/2"));
    expect(revoked).not.toContain(thumb().src);
  });

  it("retries a failed <img> once with a fresh copy, then gives up quietly", async () => {
    await emit("SIGNED_IN", "u1");
    const { container } = await mount(<PosterImage src={P1} alt="Poster One" />);
    await waitFor(() => expect(thumb().src).toBe("blob:test/1"));

    fireEvent.error(thumb());
    await waitFor(() => expect(thumb().src).toBe("blob:test/2"));
    expect(revoked).toContain("blob:test/1");

    fireEvent.error(thumb());
    await waitFor(() => expect(container.innerHTML).toBe(""));
    expect(downloads).toHaveLength(2); // exactly one automatic retry, no loop
  });

  it("renders a local blob: preview directly without downloading (planner form preview)", async () => {
    await mount(<PosterImage src="blob:http://localhost/preview-1" alt="Poster One" />);
    await waitFor(() => expect(thumb().src).toBe("blob:http://localhost/preview-1"));
    expect(downloads).toEqual([]);
  });
});
