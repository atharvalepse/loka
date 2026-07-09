import type { ReactNode } from "react";

/**
 * Standard content card with a title row. Keeps every page's sections
 * visually identical: same padding, same title style, same action slot.
 */
export function Section({
  title,
  action,
  children,
  className = "",
  dark = false,
}: {
  title?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  dark?: boolean;
}) {
  return (
    <section className={`${dark ? "card-dark" : "card"} p-5 sm:p-6 ${className}`}>
      {(title || action) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          {title && <h2 className={`section-title ${dark ? "text-white" : ""}`}>{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
