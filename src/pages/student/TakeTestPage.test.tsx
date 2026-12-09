import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const h = vi.hoisted(() => ({
  questions: [
    { id: "q-1", question_text: "Unit of resistance?", options: { A: "Ohm", B: "Volt" }, difficulty: "easy" },
    { id: "q-2", question_text: "Unit of capacitance?", options: { A: "Henry", B: "Farad" }, difficulty: "medium" },
  ] as Array<{ id: string; question_text: string; options: Record<string, string>; difficulty: string }>,
  questionsError: null as { message: string } | null,
  submitImpl: null as null | (() => Promise<{ data: any; error: any }>),
  submitCalls: 0,
}));

vi.mock("../../lib/supabaseClient", () => ({
  supabase: {
    rpc: (fn: string) => {
      if (fn === "get_test_questions") {
        return Promise.resolve({ data: h.questionsError ? null : h.questions, error: h.questionsError });
      }
      if (fn === "submit_test_attempt") {
        h.submitCalls += 1;
        if (h.submitImpl) return h.submitImpl();
        return Promise.resolve({ data: { score: 2, total: 2 }, error: null });
      }
      return Promise.resolve({ data: null, error: null });
    },
  },
}));

import { TakeTestPage } from "./TakeTestPage";

function renderTakeTest() {
  return render(
    <MemoryRouter initialEntries={["/student/tests/test-1"]}>
      <Routes>
        <Route path="/student/tests/:testId" element={<TakeTestPage />} />
      </Routes>
    </MemoryRouter>
  );
}

describe("TakeTestPage", () => {
  it("tracks answered questions, prevents duplicate submissions, and renders the server result", async () => {
    h.questionsError = null;
    h.questions = [
      { id: "q-1", question_text: "Unit of resistance?", options: { A: "Ohm", B: "Volt" }, difficulty: "easy" },
      { id: "q-2", question_text: "Unit of capacitance?", options: { A: "Henry", B: "Farad" }, difficulty: "medium" },
    ];
    h.submitCalls = 0;

    let resolveSubmit!: (v: { data: any; error: any }) => void;
    h.submitImpl = () =>
      new Promise((res) => {
        resolveSubmit = res;
      });

    renderTakeTest();

    await waitFor(() => {
      expect(screen.getByText("0 / 2 answered")).toBeTruthy();
    });

    const submitBtn = screen.getByRole("button", { name: "Submit Test" }) as HTMLButtonElement;
    expect(submitBtn.disabled).toBe(true);

    fireEvent.click(screen.getByLabelText("Ohm"));
    fireEvent.click(screen.getByLabelText("Farad"));
    expect(screen.getByText("2 / 2 answered")).toBeTruthy();
    expect(submitBtn.disabled).toBe(false);

    // Click submit twice while in flight — second click must be ignored
    fireEvent.click(submitBtn);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Submitting…" }).hasAttribute("disabled")).toBe(true);
    });
    fireEvent.click(screen.getByRole("button", { name: "Submitting…" }));
    expect(h.submitCalls).toBe(1);

    resolveSubmit({ data: { score: 2, total: 2 }, error: null });

    await waitFor(() => {
      expect(screen.getByText("2 / 2")).toBeTruthy();
    });
    expect(screen.getByText("100%")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Back to Tests" })).toBeTruthy();
  });

  it("preserves selected answers and shows alert if submission fails", async () => {
    h.submitCalls = 0;
    h.submitImpl = () => Promise.resolve({ data: null, error: { message: "Network error" } });

    renderTakeTest();

    await waitFor(() => {
      expect(screen.getByLabelText("Ohm")).toBeTruthy();
    });

    fireEvent.click(screen.getByLabelText("Ohm"));
    fireEvent.click(screen.getByLabelText("Farad"));
    fireEvent.click(screen.getByRole("button", { name: "Submit Test" }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeTruthy();
    });
    expect((screen.getByLabelText("Ohm") as HTMLInputElement).checked).toBe(true);
    expect((screen.getByLabelText("Farad") as HTMLInputElement).checked).toBe(true);
  });

  it("renders empty state when test has no questions", async () => {
    h.questions = [];
    renderTakeTest();

    await waitFor(() => {
      expect(screen.getByText("This test isn't ready yet")).toBeTruthy();
    });
  });
});
