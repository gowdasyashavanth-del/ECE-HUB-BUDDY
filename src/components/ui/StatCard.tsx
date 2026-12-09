interface StatCardProps {
  label: string;
  value: string | number;
  hint?: string;
  accent?: "default" | "copper" | "trace";
}

const ACCENT_DOT: Record<NonNullable<StatCardProps["accent"]>, string> = {
  default: "bg-line",
  copper: "bg-copper",
  trace: "bg-trace",
};

export function StatCard({ label, value, hint, accent = "default" }: StatCardProps) {
  return (
    <div className="glass-card rounded-2xl px-4 py-3.5 transition-colors hover:border-copper/50">
      <div className="flex items-center justify-between gap-2">
        <p className="font-mono text-[11px] uppercase tracking-widest text-inkmuted">{label}</p>
        <span className={`h-1.5 w-1.5 rounded-full ${ACCENT_DOT[accent]}`} aria-hidden="true" />
      </div>
      <p className="mt-1.5 font-display text-2xl font-semibold tracking-tight text-ink">{value}</p>
      {hint && <p className="mt-0.5 truncate font-mono text-[11px] text-inkmuted">{hint}</p>}
    </div>
  );
}
