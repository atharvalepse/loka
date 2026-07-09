import { AlertTriangle, Inbox, Link2, RefreshCw, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";

/** Friendly, actionable empty state. */
export function EmptyState({
  icon: Icon = Inbox,
  title,
  hint,
  action,
  className = "",
}: {
  icon?: LucideIcon;
  title: string;
  hint?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`card flex flex-col items-center gap-3 px-6 py-12 text-center ${className}`}>
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-surface2 text-mocha">
        <Icon size={22} />
      </span>
      <div>
        <p className="t-h3">{title}</p>
        {hint && <p className="t-body-sm mt-1 max-w-sm text-mocha">{hint}</p>}
      </div>
      {action}
    </div>
  );
}

/** Error state with a retry affordance — never a dead end. */
export function ErrorState({
  message,
  onRetry,
  className = "",
}: {
  message?: string | null;
  onRetry?: () => void;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={`card flex flex-col items-center gap-3 border-coral/25 px-6 py-10 text-center ${className}`}
    >
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-coral/12 text-coral">
        <AlertTriangle size={22} />
      </span>
      <div>
        <p className="t-h3">Couldn't load this view</p>
        {message && <p className="t-caption mt-1 max-w-sm break-all">{message}</p>}
      </div>
      {onRetry && (
        <button onClick={onRetry} className="btn-ghost">
          <RefreshCw size={14} /> Try again
        </button>
      )}
    </div>
  );
}

/** Shown when no workspace/politician exists yet — routes into onboarding. */
export function NoAccount() {
  return (
    <EmptyState
      icon={Link2}
      title="No workspace yet"
      hint="Set up your leader's workspace in under a minute — profile, channels and a starter content plan."
      action={
        <Link to="/welcome" className="btn-dark">
          Set up workspace
        </Link>
      }
    />
  );
}
