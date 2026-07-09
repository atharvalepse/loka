import type { ReactNode } from "react";
import { ThemeProvider } from "../lib/ThemeContext";
import { ToastProvider } from "../lib/toast";

/**
 * Minimal chrome for pages outside the workspace shell (onboarding, login):
 * theme + toasts, centered column, brand mark — no sidebar/topbar.
 */
export function PublicShell({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <ToastProvider>
        <div className="flex min-h-screen flex-col items-center px-4 py-10">
          <div className="mb-8 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-pulse to-coral text-white shadow-soft">
              <span className="text-sm font-extrabold tracking-tight">LK</span>
            </div>
            <div>
              <div className="font-display text-xl font-bold leading-none text-ink">LOKA</div>
              <div className="t-caption mt-0.5">Political Intelligence OS</div>
            </div>
          </div>
          <div className="w-full max-w-xl animate-fade-up">{children}</div>
        </div>
      </ToastProvider>
    </ThemeProvider>
  );
}
