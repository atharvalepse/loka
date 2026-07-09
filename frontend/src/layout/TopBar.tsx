import { CalendarRange, ChevronDown, Menu, Moon, Search, Sun } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { RANGES, useFilters } from "../lib/FiltersContext";
import { usePolitician } from "../lib/PoliticianContext";
import { useTheme } from "../lib/ThemeContext";
import { NotificationsBell } from "./NotificationsBell";

function initials(name: string): string {
  return name
    .split(" ")
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function RangePicker() {
  const { range, setRangeKey } = useFilters();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);
  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-2 rounded-full border border-line bg-surface px-3.5 py-2 text-sm font-medium text-coffee shadow-soft transition hover:text-ink"
      >
        <CalendarRange size={15} className="text-mocha" />
        <span className="hidden sm:inline">{range.label}</span>
        <span className="sm:hidden">{range.short}</span>
        <ChevronDown size={14} className="text-mocha" />
      </button>
      {open && (
        <div className="glass-panel absolute right-0 top-11 z-50 w-44 animate-slide-down overflow-hidden rounded-xl p-1 shadow-lift">
          {RANGES.map((r) => (
            <button
              key={r.key}
              onClick={() => {
                setRangeKey(r.key);
                setOpen(false);
              }}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition ${
                r.key === range.key
                  ? "bg-surface2 font-semibold text-ink"
                  : "text-coffee hover:bg-surface2/60"
              }`}
            >
              {r.label}
              <span className="t-caption">{r.short}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function TopBar({
  onOpenCommand,
  onOpenNav,
}: {
  onOpenCommand: () => void;
  onOpenNav: () => void;
}) {
  const navigate = useNavigate();
  const { theme, toggle } = useTheme();
  const { politicians, selected, setSelectedId } = usePolitician();

  return (
    <header className="sticky top-0 z-40 -mx-4 mb-2 border-b border-line/70 bg-canvas/70 px-4 py-3 backdrop-blur-xl lg:-mx-8 lg:px-8">
      <div className="mx-auto flex max-w-[1240px] items-center gap-3">
        {/* Mobile nav trigger */}
        <button
          onClick={onOpenNav}
          aria-label="Open navigation"
          className="flex h-10 w-10 items-center justify-center rounded-full border border-line bg-surface text-mocha shadow-soft transition hover:text-ink lg:hidden"
        >
          <Menu size={18} />
        </button>

        {/* Command trigger — the real, working search */}
        <button
          onClick={onOpenCommand}
          className="group flex h-10 flex-1 items-center gap-2.5 rounded-full border border-line bg-surface px-4 text-left shadow-soft transition hover:border-pulse/30 sm:max-w-xs"
        >
          <Search size={16} className="text-mocha transition group-hover:text-pulse" />
          <span className="flex-1 text-sm text-mocha/80">Search or jump to…</span>
          <kbd className="hidden items-center gap-0.5 rounded-md border border-line bg-surface2/60 px-1.5 py-0.5 text-[0.65rem] font-medium text-mocha sm:flex">
            ⌘K
          </kbd>
        </button>

        <div className="ml-auto flex items-center gap-2.5">
          <RangePicker />

          {politicians.length > 0 && (
            <div className="relative hidden md:block">
              <select
                aria-label="Switch workspace"
                className="appearance-none rounded-full border border-line bg-surface py-2 pl-4 pr-9 text-sm font-medium text-ink shadow-soft outline-none"
                value={selected?.id ?? ""}
                onChange={(e) => {
                  if (e.target.value === "__new") {
                    navigate("/welcome");
                    return;
                  }
                  setSelectedId(Number(e.target.value));
                }}
              >
                {politicians.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
                <option value="__new">+ New workspace…</option>
              </select>
              <ChevronDown
                size={14}
                className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-mocha"
              />
            </div>
          )}

          <NotificationsBell />

          <button
            onClick={toggle}
            aria-label="Toggle theme"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-line bg-surface text-mocha shadow-soft transition hover:text-ink"
          >
            {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
          </button>

          {selected && (
            <div
              className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-pulse to-coral text-sm font-bold text-white shadow-card"
              title={selected.name}
            >
              {initials(selected.name)}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
