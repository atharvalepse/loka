import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

// Global time window shared across modules. Pages that accept a windowHours
// argument read `windowHours` so the top-bar range control drives everything.
export interface RangeOption {
  key: string;
  label: string;
  short: string;
  hours: number;
}

export const RANGES: RangeOption[] = [
  { key: "24h", label: "Last 24 hours", short: "24h", hours: 24 },
  { key: "7d", label: "Last 7 days", short: "7d", hours: 168 },
  { key: "30d", label: "Last 30 days", short: "30d", hours: 720 },
  { key: "90d", label: "Last 90 days", short: "90d", hours: 2160 },
];

interface FiltersCtx {
  range: RangeOption;
  setRangeKey: (key: string) => void;
  windowHours: number;
}

const Ctx = createContext<FiltersCtx>({
  range: RANGES[1],
  setRangeKey: () => {},
  windowHours: 168,
});

export function FiltersProvider({ children }: { children: ReactNode }) {
  const [rangeKey, setRangeKey] = useState("7d");
  const range = useMemo(() => RANGES.find((r) => r.key === rangeKey) ?? RANGES[1], [rangeKey]);
  const value = useMemo(
    () => ({ range, setRangeKey, windowHours: range.hours }),
    [range],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useFilters = () => useContext(Ctx);
