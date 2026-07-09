import { useCountUp } from "../../lib/useCountUp";

/** Animated circular score ring (0–100) with the value in the center. */
export function ScoreRing({
  value,
  color,
  track,
  label = "sentiment",
}: {
  value: number;
  color: string;
  track: string;
  label?: string;
}) {
  const r = 52;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, value));
  const animated = useCountUp(value);
  return (
    <div
      className="relative h-36 w-36 shrink-0"
      role="img"
      aria-label={`${label} score ${Math.round(value)} out of 100`}
    >
      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
        <circle cx="60" cy="60" r={r} fill="none" stroke={track} strokeWidth="11" />
        <circle
          cx="60"
          cy="60"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="11"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (pct / 100) * c}
          style={{ transition: "stroke-dashoffset 0.8s cubic-bezier(0.16,1,0.3,1)" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="t-data text-[2rem] leading-none text-ink">{Math.round(animated)}</span>
        <span className="t-label mt-1">{label}</span>
      </div>
    </div>
  );
}
