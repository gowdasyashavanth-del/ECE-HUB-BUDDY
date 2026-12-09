import type { ReactNode } from "react";

export function PageHeader({
  title,
  subtitle,
  action,
  badge,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  badge?: ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        {badge && <div className="mb-1.5">{badge}</div>}
        <h1 className="font-display text-2xl font-semibold tracking-tight text-ink sm:text-[26px]">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-inkmuted">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}
