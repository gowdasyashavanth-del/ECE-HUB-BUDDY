export function LoadingState({ label = "Loading…" }: { label?: string }) {
  return (
    <div
      className="glass-card inline-flex items-center gap-3 rounded-2xl px-4 py-3 font-body text-inkmuted"
      role="status"
      aria-live="polite"
    >
      <span className="relative flex h-2.5 w-2.5 shrink-0">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-copper opacity-60" />
        <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-copper" />
      </span>
      <span className="text-sm">{label}</span>
    </div>
  );
}
