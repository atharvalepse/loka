import { ArrowDownRight, ArrowUpRight, type LucideIcon } from "lucide-react";
import { useCountUp } from "../../lib/useCountUp";
import { tone, type ToneKey } from "../../lib/labels";

export function Delta({ value, suffix = "" }: { value: number | null; suffix?: string }) {
  if (value == null || value === 0) return null;
  const up = value > 0;
  return (
    <span
      className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[0.7rem] font-semibold ${
        up ? "bg-leaf/15 text-leaf" : "bg-coral/15 text-coral"
      }`}
    >
      {up ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
      {up ? "+" : ""}
      {value}
      {suffix}
    </span>
  );
}

/** Big-number stat card with icon, count-up and optional period delta. */
export function Kpi({
  label,
  value,
  suffix,
  hint,
  icon: Icon,
  tone: toneKey = "accent",
  valueClass = "text-ink",
  delta,
  deltaSuffix,
}: {
  label: string;
  value: number | null;
  suffix?: string;
  hint?: string;
  icon?: LucideIcon;
  tone?: ToneKey;
  valueClass?: string;
  delta?: number | null;
  deltaSuffix?: string;
}) {
  const animated = useCountUp(value ?? 0);
  const display = value == null ? "—" : Math.round(animated).toLocaleString();
  const t = tone(toneKey);
  return (
    <div className="card card-hover p-5">
      <div className="mb-4 flex items-center justify-between">
        <span className="t-label">{label}</span>
        {Icon && (
          <span className={`flex h-9 w-9 items-center justify-center rounded-full ${t.badge}`}>
            <Icon size={16} strokeWidth={2.2} />
          </span>
        )}
      </div>
      <div className="flex items-end gap-2">
        <div className={`t-data text-[2.15rem] leading-none ${valueClass}`}>
          {display}
          {value != null && suffix}
        </div>
        {value != null && <Delta value={delta ?? null} suffix={deltaSuffix} />}
      </div>
      {hint && <div className="t-caption mt-2">{hint}</div>}
    </div>
  );
}

/** Compact stat tile for dense grids (sentiment mix, topic counts…). */
export function StatTile({
  label,
  value,
  sub,
  color,
  valueClass,
}: {
  label: string;
  value: string;
  sub?: string;
  color?: string;
  valueClass?: string;
}) {
  return (
    <div className="rounded-xl2 border border-line bg-surface p-4 shadow-soft">
      <div
        className={`t-data text-[1.65rem] leading-none ${valueClass ?? ""}`}
        style={color ? { color } : undefined}
      >
        {value}
      </div>
      <div className="t-label mt-2 truncate">{label}</div>
      {sub && <div className="t-caption mt-1 truncate">{sub}</div>}
    </div>
  );
}
