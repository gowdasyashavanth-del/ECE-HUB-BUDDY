import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { supabase } from "../../lib/supabaseClient";
import { friendlyDbError } from "../../lib/supabaseErrors";
import { PageHeader } from "../../components/ui/PageHeader";
import { LoadingState } from "../../components/ui/LoadingState";
import { ErrorState } from "../../components/ui/ErrorState";
import { EmptyState } from "../../components/ui/EmptyState";

interface RpcQuestion { id: string; question_text: string; options: Record<string, string>; difficulty: string; }

// This page never reads or sends a score/xp value anywhere. Questions
// come from get_test_questions() (no correct_answer in the response —
// structurally, not just because this UI doesn't render it), and
// submission goes through submit_test_attempt(), which takes only
// (test_id, answers) and returns the SERVER-computed result. There is
// no code path here that could show a fabricated score even if this
// component were buggy or tampered with in the browser.
export function TakeTestPage() {
  const { testId } = useParams<{ testId: string }>();
  const [questions, setQuestions] = useState<RpcQuestion[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [result, setResult] = useState<{ score: number; total: number } | null>(null);

  useEffect(() => {
    if (!supabase || !testId) return;
    let cancelled = false;

    async function load() {
      setLoadError(null);
      const { data, error } = await supabase!.rpc("get_test_questions", { p_test_id: testId });
      if (cancelled) return;
      if (error) {
        setLoadError(friendlyDbError(error, "Test"));
        return;
      }
      setQuestions((data ?? []) as RpcQuestion[]);
    }

    load();
    return () => { cancelled = true; };
  }, [testId]);

  async function handleSubmit() {
    if (!supabase || !testId) return;
    setSubmitError(null);
    setSubmitting(true);
    const { data, error } = await supabase.rpc("submit_test_attempt", { p_test_id: testId, p_answers: answers });
    setSubmitting(false);
    if (error) {
      setSubmitError(friendlyDbError(error, "Test submission"));
      return;
    }
    setResult({ score: data.score, total: data.total });
  }

  if (loadError) {
    return (
      <div className="space-y-4">
        <div className="glass-surface rounded-2xl p-4 sm:p-5">
          <PageHeader title="Test" />
        </div>
        <ErrorState message={loadError} />
      </div>
    );
  }

  if (questions === null) {
    return (
      <div className="space-y-4">
        <div className="glass-surface rounded-2xl p-4 sm:p-5">
          <PageHeader title="Test" />
        </div>
        <LoadingState label="Loading test…" />
      </div>
    );
  }

  if (result) {
    const pct = Math.round((result.score / result.total) * 100);
    return (
      <div className="space-y-4 pb-6">
        <div className="glass-surface rounded-2xl p-4 sm:p-5">
          <PageHeader
            title="Result"
            badge={
              <span className="inline-flex items-center gap-1.5 rounded-full border border-trace/30 bg-trace-light/70 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-widest text-trace-dark">
                <span className="h-1.5 w-1.5 rounded-full bg-trace" aria-hidden="true" />
                Submitted
              </span>
            }
          />
        </div>
        <div className="glass-surface max-w-sm rounded-2xl p-6 text-center">
          <p className="font-mono text-[11px] uppercase tracking-widest text-inkmuted">Score</p>
          <p className="mt-1 font-display text-3xl font-semibold text-ink">{result.score} / {result.total}</p>
          <p className="mt-1 font-mono text-sm font-medium text-copper-dark">{pct}%</p>
          <Link
            to="/student/tests"
            className="mt-5 inline-flex min-h-[40px] items-center rounded-xl border border-line bg-paper/70 px-4 py-2 text-sm font-medium text-ink transition-colors hover:border-copper hover:text-copper-dark focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-copper"
          >
            Back to Tests
          </Link>
        </div>
      </div>
    );
  }

  if (questions.length === 0) {
    return (
      <div className="space-y-4 pb-6">
        <div className="glass-surface rounded-2xl p-4 sm:p-5">
          <PageHeader title="Test" />
        </div>
        <EmptyState
          title="This test isn't ready yet"
          message="Your teacher hasn't added any questions to this test yet. Check back later."
        />
        <Link
          to="/student/tests"
          className="inline-flex min-h-[40px] items-center rounded-xl border border-line bg-paper/70 px-4 py-2 text-sm font-medium text-ink transition-colors hover:border-copper hover:text-copper-dark"
        >
          Back to Tests
        </Link>
      </div>
    );
  }

  const answeredCount = questions.filter((q) => Boolean(answers[q.id])).length;
  const allAnswered = answeredCount === questions.length;

  return (
    <div className="space-y-4 pb-6">
      <div className="glass-surface rounded-2xl p-4 sm:p-5">
        <PageHeader
          title="Test"
          subtitle={`${questions.length} question${questions.length === 1 ? "" : "s"}.`}
          badge={
            <span className="inline-flex items-center gap-1.5 rounded-full border border-copper/30 bg-copper-light/70 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-widest text-copper-dark">
              <span className="h-1.5 w-1.5 rounded-full bg-copper" aria-hidden="true" />
              Assessment Session
            </span>
          }
          action={
            <span className="rounded-full border border-line bg-paper/70 px-3 py-1 font-mono text-xs text-inkmuted">
              {answeredCount} / {questions.length} answered
            </span>
          }
        />
      </div>

      <div className="space-y-3">
        {questions.map((q, i) => (
          <div key={q.id} className="glass-card rounded-2xl p-4 sm:p-5">
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm font-medium leading-relaxed text-ink">
                <span className="mr-2 inline-flex rounded-md bg-paper/80 px-1.5 py-0.5 font-mono text-xs font-semibold text-copper-dark">
                  Q{i + 1}
                </span>
                {q.question_text}
              </p>
              {q.difficulty && (
                <span className="shrink-0 rounded-full border border-line bg-paper/70 px-2 py-0.5 font-mono text-[10px] uppercase text-inkmuted">
                  {q.difficulty}
                </span>
              )}
            </div>
            <div className="mt-3 space-y-2">
              {Object.entries(q.options).map(([key, text]) => {
                const selected = answers[q.id] === key;
                return (
                  <label
                    key={key}
                    className={`flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 text-sm transition-colors ${
                      selected
                        ? "border-copper bg-copper-light/45 text-ink"
                        : "border-line/80 bg-paper/55 text-ink hover:border-copper/50"
                    }`}
                  >
                    <input
                      type="radio"
                      name={`q-${q.id}`}
                      checked={selected}
                      onChange={() => setAnswers((a) => ({ ...a, [q.id]: key }))}
                      className="shrink-0"
                    />
                    <span className="min-w-0 break-words">{text}</span>
                  </label>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {submitError && (
        <p className="rounded-2xl border border-danger/35 bg-danger/10 px-4 py-3 text-sm text-danger" role="alert">
          {submitError}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button
          onClick={handleSubmit}
          disabled={!allAnswered || submitting}
          className="inline-flex min-h-[44px] items-center rounded-xl bg-copper px-5 py-2.5 text-sm font-medium text-oncopper transition-colors hover:bg-copper-dark disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-copper"
        >
          {submitting ? "Submitting…" : "Submit Test"}
        </button>
        {!allAnswered && (
          <p className="font-mono text-xs text-inkmuted">Answer all questions to submit.</p>
        )}
      </div>
    </div>
  );
}
