export function ErrorState({
  title = "Something went wrong",
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="rounded-2xl border border-danger/35 bg-danger/10 px-5 py-4 font-body shadow-sm" role="alert">
      <p className="font-display text-sm font-semibold text-danger">{title}</p>
      <p className="mt-1 text-sm text-ink/85">{message}</p>
      {onRetry && (
        <button
          onClick={onRetry}
          className="mt-3 rounded-lg border border-danger/35 bg-panel/70 px-3 py-1.5 text-xs font-medium text-danger transition-colors hover:bg-danger/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-danger"
        >
          Try again
        </button>
      )}
    </div>
  );
}
