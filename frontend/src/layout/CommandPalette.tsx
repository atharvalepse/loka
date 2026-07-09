import {
  ArrowRight,
  Command as CommandIcon,
  CornerDownLeft,
  type LucideIcon,
  Moon,
  Search,
  Sparkles,
  Sun,
  UserRound,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ALL_NAV } from "../lib/modules";
import { usePolitician } from "../lib/PoliticianContext";
import { useTheme } from "../lib/ThemeContext";

interface Cmd {
  id: string;
  label: string;
  hint?: string;
  group: string;
  icon: LucideIcon;
  run: () => void;
  keywords?: string;
}

export function useCommandPalette() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return { open, setOpen };
}

export function CommandPalette({ open, setOpen }: { open: boolean; setOpen: (o: boolean) => void }) {
  const navigate = useNavigate();
  const { theme, toggle } = useTheme();
  const { politicians, setSelectedId } = usePolitician();
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQ("");
      setActive(0);
      setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [open]);

  const close = useCallback(() => setOpen(false), [setOpen]);

  const commands = useMemo<Cmd[]>(() => {
    const nav: Cmd[] = ALL_NAV.map((n) => ({
      id: `nav:${n.path}`,
      label: n.label,
      hint: n.blurb,
      group: "Navigate",
      icon: n.icon,
      keywords: n.section,
      run: () => {
        navigate(n.path);
        close();
      },
    }));
    const actions: Cmd[] = [
      {
        id: "act:ask",
        label: "Ask the Assistant",
        hint: "Open the AI War Room",
        group: "Actions",
        icon: Sparkles,
        keywords: "ai war room chat strategist",
        run: () => {
          navigate("/assistant");
          close();
        },
      },
      {
        id: "act:theme",
        label: theme === "dark" ? "Switch to light mode" : "Switch to dark mode",
        group: "Actions",
        icon: theme === "dark" ? Sun : Moon,
        keywords: "theme dark light appearance",
        run: () => {
          toggle();
          close();
        },
      },
    ];
    const people: Cmd[] =
      politicians.length > 1
        ? politicians.map((p) => ({
            id: `who:${p.id}`,
            label: p.name,
            hint: [p.constituency, p.state].filter(Boolean).join(", ") || undefined,
            group: "Switch profile",
            icon: UserRound,
            keywords: "politician switch profile",
            run: () => {
              setSelectedId(p.id);
              close();
            },
          }))
        : [];
    return [...actions, ...nav, ...people];
  }, [navigate, close, theme, toggle, politicians, setSelectedId]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return commands;
    return commands.filter((c) =>
      `${c.label} ${c.hint ?? ""} ${c.keywords ?? ""} ${c.group}`.toLowerCase().includes(needle),
    );
  }, [q, commands]);

  useEffect(() => setActive(0), [q]);

  if (!open) return null;

  const groups = filtered.reduce<Record<string, Cmd[]>>((acc, c) => {
    (acc[c.group] ??= []).push(c);
    return acc;
  }, {});
  const flat = Object.values(groups).flat();

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, flat.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      flat[active]?.run();
    } else if (e.key === "Escape") {
      close();
    }
  };

  let runningIndex = -1;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center bg-black/50 px-4 pt-[12vh] backdrop-blur-sm"
      onClick={close}
    >
      <div
        className="glass-panel w-full max-w-xl animate-scale-in overflow-hidden rounded-3xl shadow-lift"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={onKeyDown}
      >
        <div className="flex items-center gap-3 border-b border-line px-4 py-3.5">
          <Search size={18} className="shrink-0 text-mocha" />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search modules, switch profile, ask AI…"
            aria-label="Search commands"
            className="flex-1 bg-transparent text-[0.95rem] text-ink outline-none placeholder:text-mocha/70"
          />
          <kbd className="hidden items-center gap-1 rounded-md border border-line bg-surface2/60 px-1.5 py-0.5 text-[0.65rem] text-mocha sm:flex">
            ESC
          </kbd>
        </div>

        <div className="max-h-[52vh] overflow-y-auto p-2">
          {flat.length === 0 && (
            <p className="px-3 py-8 text-center t-body-sm text-mocha">No matches for “{q}”.</p>
          )}
          {Object.entries(groups).map(([group, items]) => (
            <div key={group} className="mb-1">
              <div className="t-label px-3 pb-1 pt-2">{group}</div>
              {items.map((c) => {
                runningIndex++;
                const idx = runningIndex;
                const isActive = idx === active;
                const Icon = c.icon;
                return (
                  <button
                    key={c.id}
                    onMouseEnter={() => setActive(idx)}
                    onClick={c.run}
                    className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                      isActive ? "bg-surface2 text-ink" : "text-coffee hover:bg-surface2/60"
                    }`}
                  >
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                        isActive ? "bg-pulse/15 text-pulse" : "bg-surface2/70 text-mocha"
                      }`}
                    >
                      <Icon size={16} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-ink">{c.label}</span>
                      {c.hint && <span className="block truncate t-caption">{c.hint}</span>}
                    </span>
                    {isActive ? (
                      <CornerDownLeft size={15} className="shrink-0 text-mocha" />
                    ) : (
                      <ArrowRight size={14} className="shrink-0 text-clay" />
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between border-t border-line px-4 py-2.5 t-caption">
          <span className="flex items-center gap-1.5">
            <CommandIcon size={12} /> LOKA command bar
          </span>
          <span className="hidden items-center gap-3 sm:flex">
            <span>↑↓ navigate</span>
            <span>↵ select</span>
          </span>
        </div>
      </div>
    </div>
  );
}
