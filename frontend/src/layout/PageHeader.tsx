import type { ReactNode } from "react";

export function PageHeader({
  title,
  subtitle,
  eyebrow,
  display = false,
  actions,
}: {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  display?: boolean;
  actions?: ReactNode;
}) {
  return (
    <header className="mb-7 flex flex-col gap-4 lg:mb-8 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0">
        {eyebrow && <div className="t-label mb-2 text-pulse">{eyebrow}</div>}
        <h1 className={display ? "t-display" : "t-h1"}>{title}</h1>
        {subtitle && <p className="t-subhead mt-2 max-w-xl">{subtitle}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2.5">{actions}</div>}
    </header>
  );
}
