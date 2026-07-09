import { RefreshCw } from "lucide-react";
import { isRouteErrorResponse, Link, useRouteError } from "react-router-dom";

/** Route-level error boundary — a crash in one page never blanks the app. */
export function RouteError() {
  const error = useRouteError();
  const detail = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : error instanceof Error
      ? error.message
      : String(error);

  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <div className="card max-w-md p-8 text-center">
        <div className="t-label mb-2 text-coral">Something broke</div>
        <h1 className="t-h1">This view crashed</h1>
        <p className="t-body-sm mt-3 break-all text-mocha">{detail}</p>
        <div className="mt-6 flex justify-center gap-2.5">
          <button onClick={() => window.location.reload()} className="btn-dark">
            <RefreshCw size={15} /> Reload
          </button>
          <Link to="/" className="btn-ghost">
            Go to Overview
          </Link>
        </div>
      </div>
    </div>
  );
}

/** 404 — unknown paths inside the shell. */
export function NotFound() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="text-center">
        <div className="t-display text-gradient">404</div>
        <p className="t-subhead mt-2">That page doesn't exist.</p>
        <Link to="/" className="btn-dark mt-6 inline-flex">
          Back to Overview
        </Link>
      </div>
    </div>
  );
}
