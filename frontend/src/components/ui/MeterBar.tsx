/** Labeled horizontal meter (0–100). Color comes from a token class or a CSS color. */
export function MeterBar({
  label,
  value,
  display,
  color,
  colorClass = "bg-pulse",
}: {
  label: string;
  value: number; // 0–100
  display?: string;
  color?: string;
  colorClass?: string;
}) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div>
      <div className="flex items-center justify-between gap-2 t-caption">
        <span>{label}</span>
        <span className="tabular">{display ?? `${Math.round(pct)}%`}</span>
      </div>
      <div
        className="mt-1 h-2 w-full overflow-hidden rounded-full bg-surface2"
        role="progressbar"
        aria-valuenow={Math.round(pct)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label}
      >
        <div
          className={`h-full rounded-full transition-[width] duration-500 ${color ? "" : colorClass}`}
          style={{ width: `${pct}%`, ...(color ? { background: color } : {}) }}
        />
      </div>
    </div>
  );
}
