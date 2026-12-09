import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const h = vi.hoisted(() => ({
  profile: { id: "student-1", email: "student@example.edu" },
  topicCtxRes: {
    data: {
      topic_id: "top-1",
      topic_name: "Transfer Functions",
      unit_id: "u-1",
      unit_name: "Unit 1",
      subject_id: "sub-1",
      subject_name: "Control Systems",
      progress_pct: 40,
      prev_topic_id: null,
      prev_unit_id: null,
      prev_topic_name: null,
      next_topic_id: "top-2",
      next_unit_id: "u-1",
      next_topic_name: "Block Diagrams",
    } as any,
    error: null as string | null,
  },
  markCompleteId: null as string | null,
}));

vi.mock("../../contexts/AuthContext", () => ({ useAuth: () => ({ profile: h.profile }) }));

vi.mock("../../lib/study", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/study")>();
  return {
    ...actual,
    getTopicContext: vi.fn(() => Promise.resolve(h.topicCtxRes)),
  };
});

vi.mock("../../lib/supabaseClient", () => {
  function makeQuery(table: string) {
    const chain: Record<string, any> = {
      select: () => chain,
      eq: () => chain,
      is: () => chain,
      in: () => chain,
      order: () => chain,
      then: (resolve: (v: { data: any; error: null }) => void) => {
        if (table === "content") {
          return Promise.resolve({
            data: [{ id: "c-1", title: "Lecture 1", type: "notes", file_url: null, external_url: "https://example.com" }],
            error: null,
          }).then(resolve);
        }
        if (table === "tests") {
          return Promise.resolve({
            data: [{ id: "test-1", title: "Topic Quiz", duration_min: 15 }],
            error: null,
          }).then(resolve);
        }
        return Promise.resolve({ data: [], error: null }).then(resolve);
      },
    };
    return chain;
  }

  return {
    supabase: {
      from: (table: string) => makeQuery(table),
      rpc: (fn: string, args?: any) => {
        if (fn === "mark_content_complete") {
          h.markCompleteId = args?.p_content_id ?? null;
          return Promise.resolve({ data: null, error: null });
        }
        return Promise.resolve({ data: null, error: null });
      },
    },
  };
});

import { StudyWorkspace } from "./StudyWorkspace";

describe("StudyWorkspace", () => {
  it("renders topic workspace, checklist, navigation, content completion, and test links", async () => {
    render(
      <MemoryRouter>
        <StudyWorkspace topicId="top-1" focus={null} />
      </MemoryRouter>
    );

    expect(screen.getByText("Loading topic…")).toBeTruthy();

    await waitFor(() => {
      expect(screen.getByRole("heading", { level: 1, name: "Transfer Functions" })).toBeTruthy();
    });

    expect(screen.getByText("40%")).toBeTruthy();
    expect(screen.getByText("Study checklist")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Continue: read content" })).toBeTruthy();
    expect(screen.getAllByText(/Block Diagrams/).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("button", { name: "Mark complete" }));
    await waitFor(() => {
      expect(h.markCompleteId).toBe("c-1");
      expect(screen.getByText("✓ Completed")).toBeTruthy();
    });
  });

  it("renders error state and notfound state cleanly", async () => {
    h.topicCtxRes = { data: null, error: "Could not load topic." };
    render(
      <MemoryRouter>
        <StudyWorkspace topicId="top-1" focus={null} />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeTruthy();
    });

    h.topicCtxRes = { data: null, error: null };
    render(
      <MemoryRouter>
        <StudyWorkspace topicId="top-missing" focus={null} />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Topic not found or unavailable.")).toBeTruthy();
    });
  });
});
