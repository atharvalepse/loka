import { Check, Circle, X } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { getOnboardingStatus } from "../../lib/api";
import { useData } from "../../lib/useData";

/** Dismissible setup checklist shown on Overview until the workspace is fully set up. */
export function GettingStarted({ politicianId }: { politicianId: number }) {
  const { data } = useData(() => getOnboardingStatus(politicianId), politicianId);
  const dismissKey = `loka-onboarding-dismissed-${politicianId}`;
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(dismissKey) === "1";
    } catch {
      return false;
    }
  });

  if (dismissed || !data || data.pct === 100) return null;

  return (
    <section className="card mb-5 p-5" aria-label="Getting started checklist">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <h2 className="section-title">Getting started</h2>
          <span className="t-caption shrink-0">
            {data.done} of {data.total} done
          </span>
        </div>
        <button
          onClick={() => {
            setDismissed(true);
            try {
              localStorage.setItem(dismissKey, "1");
            } catch {
              /* ignore */
            }
          }}
          aria-label="Dismiss getting started checklist"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-mocha transition hover:bg-surface2 hover:text-ink"
        >
          <X size={15} />
        </button>
      </div>

      <div
        className="mb-4 h-1.5 w-full overflow-hidden rounded-full bg-surface2"
        role="progressbar"
        aria-valuenow={data.pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Setup progress"
      >
        <div
          className="h-full rounded-full bg-gradient-to-r from-pulse to-sun transition-[width] duration-500"
          style={{ width: `${data.pct}%` }}
        />
      </div>

      <ul className="grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
        {data.steps.map((s) => (
          <li key={s.key}>
            {s.done ? (
              <span className="flex items-center gap-2 t-body-sm text-mocha">
                <Check size={15} className="shrink-0 text-leaf" />
                <s className="decoration-clay/60">{s.label}</s>
              </span>
            ) : (
              <Link
                to={s.link}
                className="group flex items-center gap-2 t-body-sm text-ink transition hover:text-pulse"
              >
                <Circle size={15} className="shrink-0 text-clay transition group-hover:text-pulse" />
                {s.label}
              </Link>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
