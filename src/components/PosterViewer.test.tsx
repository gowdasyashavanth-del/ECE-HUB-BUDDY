import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type DownloadResult = { data: Blob | null; error: { message: string } | null };

const h = vi.hoisted(() => ({
  authCb: null as null | ((event: string, session: unknown) => void),
  download: null as null | ((path: string) => Promise<DownloadResult>),
}));

vi.mock("../lib/supabaseClient", () => ({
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

import { PosterViewer, VIEWER_HISTORY_KEY } from "./PosterViewer";
import { PosterImage, clearPosterCache, refreshPosterCacheEntry } from "../lib/posterUpload";

const P1 = "user-1/announcements/aaa-poster-one.png";
const P2 = "user-1/announcements/bbb-poster-two.png";

let seq = 0;
let revoked: string[] = [];
let downloads: string[] = [];

const hasFlag = () => typeof (window.history.state as Record<string, unknown> | null)?.[VIEWER_HISTORY_KEY] === "string";
const dialog = () => screen.queryByRole("dialog");

beforeEach(() => {
  seq = 0;
  revoked = [];
  downloads = [];
  Object.defineProperty(URL, "createObjectURL", { configurable: true, writable: true, value: () => `blob:test/${++seq}` });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, writable: true, value: (u: string) => void revoked.push(u) });
  h.download = (p) => {
    downloads.push(p);
    return Promise.resolve({ data: new Blob(["x"], { type: "image/png" }), error: null });
  };
  window.history.replaceState(null, "", "/");
  act(() => {
    h.authCb?.("SIGNED_IN", { user: { id: "u1" } });
  });
});

afterEach(async () => {
  // Unmount first (so clearing the cache doesn't make still-mounted components
  // re-download), let any in-flight history traversal settle, then reset the
  // module-level cache + owner.
  cleanup();
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
  act(() => {
    h.authCb?.("SIGNED_OUT", null);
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

// ---------------------------------------------------------------------------
// PosterViewer (overlay) on its own
// ---------------------------------------------------------------------------
describe("PosterViewer", () => {
  const renderViewer = (props: Partial<React.ComponentProps<typeof PosterViewer>> = {}) => {
    const onClose = vi.fn();
    const utils = render(<PosterViewer url="blob:test/v" alt="Exam timetable" onClose={onClose} {...props} />);
    return { onClose, ...utils };
  };
  const viewerImg = () => within(screen.getByRole("dialog")).getByRole("img", { name: "Exam timetable" }) as HTMLImageElement;

  it("is a modal dialog on a dark backdrop with a labelled, focused close button, rendered outside the page container", () => {
    const { container } = renderViewer();
    const dlg = screen.getByRole("dialog", { name: /image viewer: exam timetable/i });
    expect(dlg.getAttribute("aria-modal")).toBe("true");
    expect(dlg.className).toMatch(/bg-black/);
    expect(container.contains(dlg)).toBe(false); // portalled to <body>
    expect(dlg.parentElement).toBe(document.body);
    const close = screen.getByRole("button", { name: "Close image viewer" });
    expect(document.activeElement).toBe(close);
    expect(viewerImg().alt).toBe("Exam timetable");
  });

  it("closes on Escape, and Escape does not reach other window keydown handlers (e.g. a modal underneath)", () => {
    const underneath = vi.fn();
    window.addEventListener("keydown", underneath);
    const { onClose } = renderViewer();
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(underneath).not.toHaveBeenCalled();
    window.removeEventListener("keydown", underneath);
  });

  it("stops handling Escape once unmounted (listener cleanup)", () => {
    const { onClose, unmount } = renderViewer();
    unmount();
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(onClose).not.toHaveBeenCalled();
  });

  it("closes from the Close button and from tapping the empty area around a fitted image", () => {
    const { onClose } = renderViewer();
    fireEvent.click(screen.getByRole("button", { name: "Close image viewer" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.click(viewerImg().parentElement!);
    expect(onClose).toHaveBeenCalledTimes(2);
    fireEvent.click(viewerImg()); // tapping the image itself zooms, it does not close
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("zooms with the buttons within 100%–400%", () => {
    renderViewer();
    const zoomIn = screen.getByRole("button", { name: "Zoom in" }) as HTMLButtonElement;
    const zoomOut = screen.getByRole("button", { name: "Zoom out" }) as HTMLButtonElement;
    expect(zoomOut.disabled).toBe(true);
    for (let i = 0; i < 6; i++) fireEvent.click(zoomIn);
    expect(viewerImg().style.width).toBe("400%");
    expect(zoomIn.disabled).toBe(true);
    fireEvent.click(zoomOut);
    expect(viewerImg().style.width).toBe("350%");
    fireEvent.click(screen.getByRole("button", { name: /reset zoom/i }));
    expect(viewerImg().style.width).toBe("");
    expect(viewerImg().style.maxWidth).toBe("100%");
  });

  it("zooms with the keyboard (+, -, 0) and by tapping the image", () => {
    renderViewer();
    fireEvent.keyDown(document.body, { key: "+" });
    expect(viewerImg().style.width).toBe("150%");
    fireEvent.keyDown(document.body, { key: "-" });
    expect(viewerImg().style.width).toBe("");
    fireEvent.click(viewerImg());
    expect(viewerImg().style.width).toBe("200%");
    fireEvent.keyDown(document.body, { key: "0" });
    expect(viewerImg().style.width).toBe("");
  });

  it("makes the zoomed image area scrollable/focusable for keyboard users", () => {
    renderViewer();
    const area = viewerImg().parentElement!;
    expect(area.getAttribute("tabindex")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
    expect(area.getAttribute("tabindex")).toBe("0");
    expect(area.className).toMatch(/overflow-auto/);
  });

  it("shows a loading state until the image has loaded", () => {
    renderViewer();
    expect(screen.getByRole("status").textContent).toMatch(/loading image/i);
    fireEvent.load(viewerImg());
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("shows an error with Try again when the image fails, and recovers after a retry", async () => {
    const onRetry = vi.fn().mockResolvedValue(true);
    renderViewer({ onRetry });
    fireEvent.error(viewerImg());
    expect(screen.getByRole("alert").textContent).toMatch(/couldn.t be loaded/i);
    expect(within(screen.getByRole("dialog")).queryByRole("img")).toBeNull();

    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Try again" })));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(viewerImg()).toBeTruthy();
  });

  it("stays in the error state (not endlessly loading) when Try again reports that the refresh failed", async () => {
    const onRetry = vi.fn().mockResolvedValue(false);
    renderViewer({ onRetry });
    fireEvent.error(viewerImg());
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Try again" })));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("alert").textContent).toMatch(/couldn.t be loaded/i);
    expect(screen.queryByRole("status")).toBeNull();
    expect(within(screen.getByRole("dialog")).queryByRole("img")).toBeNull();
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
  });

  it("treats a rejected retry like a failed refresh", async () => {
    renderViewer({ onRetry: vi.fn().mockRejectedValue(new Error("network")) });
    fireEvent.error(viewerImg());
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Try again" })));
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("keeps Tab focus inside the dialog (wraps in both directions)", () => {
    renderViewer();
    const buttons = within(screen.getByRole("dialog"))
      .getAllByRole("button")
      .filter((b) => !(b as HTMLButtonElement).disabled); // "Zoom out" is disabled at 100%
    const first = buttons[0];
    const last = buttons[buttons.length - 1];
    last.focus();
    fireEvent.keyDown(last, { key: "Tab" });
    expect(document.activeElement).toBe(first);
    fireEvent.keyDown(first, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(last);
  });
});

// ---------------------------------------------------------------------------
// PosterImage -> in-app viewer, repeatedly, with history/Escape/Back
// ---------------------------------------------------------------------------
describe("PosterImage opens an in-app viewer", () => {
  const openBtn = (name: string) => screen.findByRole("button", { name: `View full image: ${name}` });
  const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

  it("never renders a link that opens a new browser tab", async () => {
    await mount(<PosterImage src={P1} alt="Poster One" />);
    await openBtn("Poster One");
    expect(document.querySelector('a[target="_blank"]')).toBeNull();
    expect(document.querySelector("a[href^='blob:']")).toBeNull();
  });

  it("opens the viewer on click with the same image and alt text", async () => {
    await mount(<PosterImage src={P1} alt="Poster One" />);
    fireEvent.click(await openBtn("Poster One"));
    const dlg = screen.getByRole("dialog", { name: /poster one/i });
    const img = within(dlg).getByRole("img", { name: "Poster One" }) as HTMLImageElement;
    expect(img.src).toBe("blob:test/1");
  });

  it("can be opened and closed repeatedly (the reported bug) with a valid image every time, via the Close button", async () => {
    await mount(<PosterImage src={P1} alt="Poster One" />);
    for (let i = 0; i < 4; i++) {
      fireEvent.click(await openBtn("Poster One"));
      const img = within(screen.getByRole("dialog")).getByRole("img", { name: "Poster One" }) as HTMLImageElement;
      expect(img.src).toBe("blob:test/1");
      fireEvent.click(screen.getByRole("button", { name: "Close image viewer" }));
      await waitFor(() => expect(dialog()).toBeNull());
      expect(hasFlag()).toBe(false);
    }
    expect(revoked).toEqual([]);
    expect(downloads).toHaveLength(1);
  });

  it("still opens the same image after the auth SIGNED_IN event that fires when the tab regains focus", async () => {
    await mount(<PosterImage src={P1} alt="Poster One" />);
    fireEvent.click(await openBtn("Poster One"));
    fireEvent.click(screen.getByRole("button", { name: "Close image viewer" }));
    await waitFor(() => expect(dialog()).toBeNull());

    // what supabase-js does when the user returns to the tab
    await act(async () => {
      h.authCb!("SIGNED_IN", { user: { id: "u1" } });
    });

    fireEvent.click(await openBtn("Poster One"));
    const img = within(screen.getByRole("dialog")).getByRole("img", { name: "Poster One" }) as HTMLImageElement;
    expect(img.src).toBe("blob:test/1");
    expect(revoked).toEqual([]);
  });

  it("opens different images independently, one viewer at a time", async () => {
    await mount(
      <>
        <PosterImage src={P1} alt="Poster One" />
        <PosterImage src={P2} alt="Poster Two" />
      </>
    );
    fireEvent.click(await openBtn("Poster One"));
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    expect(screen.getByRole("dialog").getAttribute("aria-label")).toMatch(/poster one/i);
    fireEvent.click(screen.getByRole("button", { name: "Close image viewer" }));
    await waitFor(() => expect(dialog()).toBeNull());

    fireEvent.click(await openBtn("Poster Two"));
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    expect(screen.getByRole("dialog").getAttribute("aria-label")).toMatch(/poster two/i);
    const img = within(screen.getByRole("dialog")).getByRole("img", { name: "Poster Two" }) as HTMLImageElement;
    expect(img.src).toBe("blob:test/2");
  });

  it("closes on Escape, removes its history entry, and returns focus to the thumbnail without scrolling", async () => {
    const focusSpy = vi.spyOn(HTMLElement.prototype, "focus");
    const scrollSpy = vi.fn();
    window.scrollTo = scrollSpy as unknown as typeof window.scrollTo;
    await mount(<PosterImage src={P1} alt="Poster One" />);
    const trigger = await openBtn("Poster One");
    fireEvent.click(trigger);
    expect(hasFlag()).toBe(true);

    fireEvent.keyDown(document.body, { key: "Escape" });
    await waitFor(() => expect(dialog()).toBeNull());
    expect(hasFlag()).toBe(false);
    expect(document.activeElement).toBe(trigger);
    expect(focusSpy.mock.calls.some(([opts]) => (opts as FocusOptions | undefined)?.preventScroll === true)).toBe(true);
    expect(scrollSpy).not.toHaveBeenCalled();
  });

  it("closes on browser/Android Back, staying on the same page", async () => {
    await mount(<PosterImage src={P1} alt="Poster One" />);
    window.history.replaceState({ usr: "list" }, "", "/student/announcements");
    fireEvent.click(await openBtn("Poster One"));
    expect(hasFlag()).toBe(true);
    expect(window.location.pathname).toBe("/student/announcements");

    act(() => window.history.back());
    await waitFor(() => expect(dialog()).toBeNull());
    expect(window.location.pathname).toBe("/student/announcements");
    expect((window.history.state as { usr?: string }).usr).toBe("list");
    expect(hasFlag()).toBe(false);
  });

  it("can be reopened after being closed with Back", async () => {
    await mount(<PosterImage src={P1} alt="Poster One" />);
    for (let i = 0; i < 3; i++) {
      fireEvent.click(await openBtn("Poster One"));
      expect(dialog()).not.toBeNull();
      act(() => window.history.back());
      await waitFor(() => expect(dialog()).toBeNull());
    }
    expect(downloads).toHaveLength(1);
  });

  // -------- Browser history: Forward / stale entries (regression) --------
  // keyed, so removing one really unmounts it (instead of React reusing its instance)
  const posters = (...which: Array<"one" | "two">) => (
    <>
      {which.map((w) =>
        w === "one" ? <PosterImage key="one" src={P1} alt="Poster One" /> : <PosterImage key="two" src={P2} alt="Poster Two" />
      )}
    </>
  );
  const twoPosters = () => posters("one", "two");
  const labelOf = () => screen.getByRole("dialog").getAttribute("aria-label") ?? "";

  it("Forward after closing reopens that viewer; closing it again works, and other posters still open/close afterwards", async () => {
    await mount(twoPosters());
    window.history.replaceState({ usr: "list" }, "", "/student/announcements");

    // 1-2. open Poster One, close it with Escape
    fireEvent.click(await openBtn("Poster One"));
    fireEvent.keyDown(document.body, { key: "Escape" });
    await waitFor(() => expect(dialog()).toBeNull());
    expect(hasFlag()).toBe(false);

    // 3. browser Forward: the old viewer entry becomes current -> its viewer reopens
    act(() => window.history.forward());
    await waitFor(() => expect(dialog()).not.toBeNull());
    expect(labelOf()).toMatch(/poster one/i);
    expect(hasFlag()).toBe(true);

    // close it again (Close button), then 4-5. open ANOTHER poster and close it
    fireEvent.click(screen.getByRole("button", { name: "Close image viewer" }));
    await waitFor(() => expect(dialog()).toBeNull());
    expect(hasFlag()).toBe(false);

    fireEvent.click(await openBtn("Poster Two"));
    expect(labelOf()).toMatch(/poster two/i);
    fireEvent.click(screen.getByRole("button", { name: "Close image viewer" }));
    await waitFor(() => expect(dialog()).toBeNull());

    // and repeated open/close of both keeps working, on the same page
    for (const name of ["Poster One", "Poster Two", "Poster One"]) {
      fireEvent.click(await openBtn(name));
      expect(dialog()).not.toBeNull();
      fireEvent.keyDown(document.body, { key: "Escape" });
      await waitFor(() => expect(dialog()).toBeNull());
    }
    expect(window.location.pathname).toBe("/student/announcements");
    expect((window.history.state as { usr?: string }).usr).toBe("list");
    expect(hasFlag()).toBe(false);
  });

  it("an inert stale entry (its viewer is gone) cannot keep another viewer open: open B, close B, repeatedly", async () => {
    const view = await mount(twoPosters());
    window.history.replaceState({ usr: "list" }, "", "/student/announcements");

    // open + close Poster One, leaving its entry as the forward entry...
    fireEvent.click(await openBtn("Poster One"));
    fireEvent.keyDown(document.body, { key: "Escape" });
    await waitFor(() => expect(dialog()).toBeNull());

    // ...whose owner then unmounts (e.g. the list re-rendered without it)
    view.rerender(posters("two"));
    act(() => window.history.forward());
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(hasFlag()).toBe(true); // we are sitting on the stale entry...
    expect(dialog()).toBeNull(); // ...which opens nothing

    // the exact failing sequence: open another poster, close it
    for (let i = 0; i < 3; i++) {
      fireEvent.click(await openBtn("Poster Two"));
      expect(dialog()).not.toBeNull();
      fireEvent.keyDown(document.body, { key: "Escape" });
      await waitFor(() => expect(dialog()).toBeNull());
    }
    expect(window.location.pathname).toBe("/student/announcements");
  });

  it("a second Escape / Close pressed before Back has landed pops only one history entry", async () => {
    await mount(<PosterImage src={P1} alt="Poster One" />);
    window.history.replaceState({ usr: "list" }, "", "/student/announcements");
    fireEvent.click(await openBtn("Poster One"));
    const backSpy = vi.spyOn(window.history, "back");

    fireEvent.keyDown(document.body, { key: "Escape" });
    fireEvent.keyDown(document.body, { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "Close image viewer" }));
    expect(backSpy).toHaveBeenCalledTimes(1);

    await waitFor(() => expect(dialog()).toBeNull());
    expect((window.history.state as { usr?: string }).usr).toBe("list");
    expect(window.location.pathname).toBe("/student/announcements");
    backSpy.mockRestore();

    // and it still opens/closes normally afterwards
    fireEvent.click(await openBtn("Poster One"));
    fireEvent.click(screen.getByRole("button", { name: "Close image viewer" }));
    await waitFor(() => expect(dialog()).toBeNull());
  });

  it("pushes exactly one history entry per open, even under React.StrictMode", async () => {
    await mount(
      <React.StrictMode>
        <PosterImage src={P1} alt="Poster One" />
      </React.StrictMode>
    );
    const trigger = await openBtn("Poster One");
    const pushSpy = vi.spyOn(window.history, "pushState");
    fireEvent.click(trigger);
    expect(pushSpy).toHaveBeenCalledTimes(1);
    expect(dialog()).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Close image viewer" }));
    await waitFor(() => expect(dialog()).toBeNull());
    expect(hasFlag()).toBe(false);
  });

  it("Escape closes only the viewer while it is open; a modal underneath still gets Escape when it is not", async () => {
    const modalEscape = vi.fn();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && modalEscape();
    window.addEventListener("keydown", onKey); // like planner EventDetail
    await mount(<PosterImage src={P1} alt="Poster One" />);
    fireEvent.click(await openBtn("Poster One"));
    fireEvent.keyDown(document.body, { key: "Escape" });
    await waitFor(() => expect(dialog()).toBeNull());
    expect(modalEscape).not.toHaveBeenCalled();

    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(modalEscape).toHaveBeenCalledTimes(1);
    window.removeEventListener("keydown", onKey);
  });

  it("does not submit a surrounding <form> (planner event form preview)", async () => {
    const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault());
    await mount(
      <form onSubmit={onSubmit}>
        <PosterImage src="blob:http://localhost/preview-1" alt="Poster preview" />
      </form>
    );
    fireEvent.click(await screen.findByRole("button", { name: "View full image: Poster preview" }));
    expect(dialog()).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Close image viewer" }));
    await waitFor(() => expect(dialog()).toBeNull());
    expect(onSubmit).not.toHaveBeenCalled();
    expect(downloads).toEqual([]);
  });

  it("removes its history entry and listeners if the thumbnail unmounts while the viewer is open", async () => {
    const { unmount } = await mount(<PosterImage src={P1} alt="Poster One" />);
    fireEvent.click(await openBtn("Poster One"));
    expect(hasFlag()).toBe(true);
    unmount();
    expect(dialog()).toBeNull();
    await waitFor(() => expect(hasFlag()).toBe(false));
  });

  it("Try again in the viewer fetches a fresh copy and keeps the viewer open", async () => {
    await mount(<PosterImage src={P1} alt="Poster One" />);
    fireEvent.click(await openBtn("Poster One"));
    fireEvent.error(within(screen.getByRole("dialog")).getByRole("img", { name: "Poster One" }));
    expect(screen.getByRole("alert")).toBeTruthy();

    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Try again" })));
    await settle();

    expect(downloads).toHaveLength(2);
    expect(dialog()).not.toBeNull();
    const img = within(screen.getByRole("dialog")).getByRole("img", { name: "Poster One" }) as HTMLImageElement;
    expect(img.src).toBe("blob:test/2");
    expect(revoked).toContain("blob:test/1");
  });

  // -------- Cache refresh vs. genuine cache clear (viewer must stay mounted on a successful refresh) --------
  const deferDownloads = () => {
    const waiting: Array<(r: DownloadResult) => void> = [];
    h.download = (p) => {
      downloads.push(p);
      return new Promise<DownloadResult>((resolve) => waiting.push(resolve));
    };
    const finish = async (succeed: boolean) => {
      await act(async () => {
        waiting.shift()!(succeed ? { data: new Blob(["x"], { type: "image/png" }), error: null } : { data: null, error: { message: "boom" } });
      });
    };
    return { finish, pending: () => waiting.length };
  };
  const instant = () => {
    h.download = (p) => {
      downloads.push(p);
      return Promise.resolve({ data: new Blob(["x"], { type: "image/png" }), error: null });
    };
  };
  /** Records whether any of `targets` was ever removed from the DOM under `root`. */
  const watchRemoval = (root: Node, ...targets: Node[]) => {
    const records: MutationRecord[] = [];
    const mo = new MutationObserver((r) => records.push(...r));
    mo.observe(root, { childList: true, subtree: true });
    return {
      removed: () => {
        records.push(...mo.takeRecords());
        return records.some((r) => Array.from(r.removedNodes).some((n) => targets.some((t) => n === t || n.contains(t))));
      },
      stop: () => mo.disconnect(),
    };
  };
  const viewerImgEl = () => within(screen.getByRole("dialog")).getByRole("img", { name: "Poster One" }) as HTMLImageElement;

  it("Try again keeps the viewer open and mounted throughout a successful refresh", async () => {
    const view = await mount(<PosterImage src={P1} alt="Poster One" />);
    const trigger = await openBtn("Poster One");
    fireEvent.click(trigger);
    const dlg = screen.getByRole("dialog");
    expect(viewerImgEl().src).toBe("blob:test/1");
    fireEvent.error(viewerImgEl());
    expect(screen.getByRole("alert")).toBeTruthy();

    const dl = deferDownloads();
    const watch = watchRemoval(document.body, dlg, trigger);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Try again" })));

    // refresh in flight: viewer + thumbnail still there, showing a loading state (not blank / not closed)
    expect(dl.pending()).toBe(1);
    expect(screen.getByRole("dialog")).toBe(dlg);
    expect(screen.getByRole("status").textContent).toMatch(/loading image/i);
    expect(view.container.contains(trigger)).toBe(true);

    await dl.finish(true);

    expect(screen.getByRole("dialog")).toBe(dlg); // same DOM node: never remounted
    expect(viewerImgEl().src).toBe("blob:test/2");
    expect(revoked).toEqual(["blob:test/1"]);
    expect(history.state && (history.state as Record<string, unknown>)[VIEWER_HISTORY_KEY]).toBeTruthy(); // still on its history entry
    expect(watch.removed()).toBe(false);
    watch.stop();

    fireEvent.load(viewerImgEl());
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    // and it still closes normally
    fireEvent.click(screen.getByRole("button", { name: "Close image viewer" }));
    await waitFor(() => expect(dialog()).toBeNull());
    expect(hasFlag()).toBe(false);
  });

  it("keeps the thumbnail mounted, with no loading flash, while a cached URL is replaced by a refresh", async () => {
    const view = await mount(<PosterImage src={P1} alt="Poster One" />);
    const trigger = await openBtn("Poster One");
    const img = view.container.querySelector("img") as HTMLImageElement;
    expect(img.src).toBe("blob:test/1");
    const watch = watchRemoval(view.container, trigger, img);

    let ok = false;
    await act(async () => {
      ok = await refreshPosterCacheEntry(P1);
    });

    expect(ok).toBe(true);
    expect(view.container.contains(trigger)).toBe(true);
    expect(view.container.querySelector("img")).toBe(img); // same element, new src
    expect(img.src).toBe("blob:test/2");
    expect(screen.queryByText("Loading image…")).toBeNull();
    expect(revoked).toEqual(["blob:test/1"]);
    expect(watch.removed()).toBe(false);
    watch.stop();
  });

  it("a genuine cache clear still drops the revoked URL and reloads it", async () => {
    const view = await mount(<PosterImage src={P1} alt="Poster One" />);
    await openBtn("Poster One");
    expect((view.container.querySelector("img") as HTMLImageElement).src).toBe("blob:test/1");

    const dl = deferDownloads();
    await act(async () => clearPosterCache());

    // revoked URL is gone from the DOM while the fresh copy loads
    expect(revoked).toContain("blob:test/1");
    expect(view.container.querySelector("img")).toBeNull();
    expect(screen.getByText("Loading image…")).toBeTruthy();
    expect(dl.pending()).toBe(1);

    await dl.finish(true);
    const img = (await screen.findByRole("img", { name: "Poster One" })) as HTMLImageElement;
    expect(img.src).toBe("blob:test/2");
    expect(revoked).not.toContain(img.src);
  });

  it("a failed refresh shows the error state in the open viewer (no broken image, no endless loading) and can be retried", async () => {
    await mount(<PosterImage src={P1} alt="Poster One" />);
    fireEvent.click(await openBtn("Poster One"));
    fireEvent.error(viewerImgEl());

    const dl = deferDownloads();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Try again" })));
    expect(screen.getByRole("status")).toBeTruthy(); // refreshing
    await dl.finish(false); // ...and it fails

    expect(dialog()).not.toBeNull(); // viewer still open
    expect(screen.getByRole("alert").textContent).toMatch(/couldn.t be loaded/i);
    expect(screen.queryByRole("status")).toBeNull(); // not stuck loading
    expect(within(screen.getByRole("dialog")).queryByRole("img")).toBeNull(); // no broken <img>
    expect(revoked).toEqual([]); // the old (still-valid) URL was not revoked by the failed refresh

    // retry again, this time it succeeds
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Try again" })));
    await dl.finish(true);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(viewerImgEl().src).toBe("blob:test/2");
    fireEvent.load(viewerImgEl());
    expect(screen.queryByRole("status")).toBeNull();
    instant();
  });

  it("keeps the announcement list scroll position when the viewer opens and closes", async () => {
    const { container } = await mount(
      <div id="scroller" style={{ height: 100, overflow: "auto" }}>
        <PosterImage src={P1} alt="Poster One" />
      </div>
    );
    const scroller = container.querySelector("#scroller") as HTMLElement;
    scroller.scrollTop = 240;
    const before = scroller.scrollTop;
    fireEvent.click(await openBtn("Poster One"));
    fireEvent.keyDown(document.body, { key: "Escape" });
    await waitFor(() => expect(dialog()).toBeNull());
    expect(scroller.scrollTop).toBe(before);
    expect(document.body.style.overflow).toBe(""); // body scroll is never locked/reset
  });
});
