import { PanelLeftClose, PanelLeftOpen, Sparkles, X } from "lucide-react";
import { useEffect, useState } from "react";
import { NavLink } from "react-router-dom";
import { NAV, NAV_SECONDARY, NAV_SECTIONS, type NavItem } from "../lib/modules";
import { usePolitician } from "../lib/PoliticianContext";

function initials(name: string): string {
  return name
    .split(" ")
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function RailLink({
  item,
  collapsed,
  onNavigate,
}: {
  item: NavItem;
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.path}
      end={item.path === "/"}
      onClick={onNavigate}
      title={collapsed ? `${item.label} — ${item.blurb}` : undefined}
      className={({ isActive }) =>
        `group relative flex items-center rounded-xl text-sm font-medium transition ${
          collapsed ? "h-11 w-11 justify-center" : "gap-3 px-3 py-2.5"
        } ${
          isActive
            ? "bg-inverse text-onInverse shadow-soft"
            : "text-coffee hover:bg-surface2/70 hover:text-ink"
        }`
      }
    >
      {({ isActive }) => (
        <>
          <span className="relative flex shrink-0 items-center justify-center">
            <Icon size={19} strokeWidth={2} />
            {item.accent && !isActive && (
              <span className="absolute -right-1 -top-1 h-1.5 w-1.5 rounded-full bg-pulse" />
            )}
          </span>
          {!collapsed && <span className="truncate">{item.label}</span>}
          {!collapsed && item.accent && !isActive && (
            <Sparkles size={13} className="ml-auto shrink-0 text-pulse" />
          )}
          {collapsed && (
            <span className="pointer-events-none absolute left-[54px] z-30 whitespace-nowrap rounded-lg bg-inverse px-2.5 py-1 text-xs font-medium text-onInverse opacity-0 shadow-card transition group-hover:opacity-100">
              {item.label}
            </span>
          )}
        </>
      )}
    </NavLink>
  );
}

function SidebarBody({
  collapsed,
  setCollapsed,
  onNavigate,
  showCollapseToggle,
}: {
  collapsed: boolean;
  setCollapsed?: (v: boolean) => void;
  onNavigate?: () => void;
  showCollapseToggle: boolean;
}) {
  const { selected } = usePolitician();

  return (
    <div className="flex h-full flex-col gap-4 py-5">
      {/* Brand */}
      <div className={`flex items-center ${collapsed ? "justify-center px-0" : "px-3"}`}>
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-pulse to-coral text-white shadow-soft">
          <span className="text-sm font-extrabold tracking-tight">LK</span>
        </div>
        {!collapsed && (
          <div className="ml-3 min-w-0">
            <div className="font-display text-lg font-bold leading-none text-ink">LOKA</div>
            <div className="t-caption mt-0.5 truncate">Intelligence OS</div>
          </div>
        )}
        {showCollapseToggle && setCollapsed && !collapsed && (
          <button
            onClick={() => setCollapsed(true)}
            aria-label="Collapse sidebar"
            className="ml-auto text-mocha transition hover:text-ink"
          >
            <PanelLeftClose size={18} />
          </button>
        )}
      </div>

      {showCollapseToggle && setCollapsed && collapsed && (
        <button
          onClick={() => setCollapsed(false)}
          aria-label="Expand sidebar"
          className="mx-auto text-mocha transition hover:text-ink"
        >
          <PanelLeftOpen size={18} />
        </button>
      )}

      {/* Grouped nav */}
      <nav className="flex flex-1 flex-col gap-1 overflow-y-auto px-2 no-scrollbar">
        {NAV_SECTIONS.map((section) => {
          const items = NAV.filter((n) => n.section === section);
          if (!items.length) return null;
          return (
            <div key={section} className="mb-1.5 w-full">
              {!collapsed && <div className="t-label px-3 pb-1.5 pt-2">{section}</div>}
              {collapsed && <div className="mx-auto my-1.5 h-px w-6 bg-line" />}
              <div className={`flex flex-col gap-1 ${collapsed ? "items-center" : ""}`}>
                {items.map((item) => (
                  <RailLink key={item.path} item={item} collapsed={collapsed} onNavigate={onNavigate} />
                ))}
              </div>
            </div>
          );
        })}
      </nav>

      {/* Secondary + profile */}
      <div className={`flex flex-col gap-1 ${collapsed ? "items-center px-2" : "px-2"}`}>
        {NAV_SECONDARY.map((item) => (
          <RailLink key={item.path} item={item} collapsed={collapsed} onNavigate={onNavigate} />
        ))}
        {selected && !collapsed && (
          <div className="mt-2 flex items-center gap-2.5 rounded-xl border border-line bg-surface2/50 px-3 py-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-pulse to-coral text-xs font-bold text-white">
              {initials(selected.name)}
            </span>
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-ink">{selected.name}</div>
              <div className="t-caption truncate">{selected.constituency ?? "—"}</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function Sidebar({ mobileOpen, onClose }: { mobileOpen: boolean; onClose: () => void }) {
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem("loka-sidebar-collapsed") === "1";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem("loka-sidebar-collapsed", collapsed ? "1" : "0");
    } catch {
      /* ignore */
    }
  }, [collapsed]);

  return (
    <>
      {/* Desktop rail */}
      <aside
        className={`sticky top-0 hidden h-screen shrink-0 border-r border-line/70 transition-[width] duration-300 lg:block ${
          collapsed ? "w-[76px]" : "w-[244px]"
        }`}
      >
        <SidebarBody collapsed={collapsed} setCollapsed={setCollapsed} showCollapseToggle />
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-[90] lg:hidden">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
          <aside className="glass-panel absolute left-0 top-0 h-full w-[260px] animate-slide-down rounded-r-3xl">
            <button
              onClick={onClose}
              aria-label="Close navigation"
              className="absolute right-3 top-5 z-10 text-mocha transition hover:text-ink"
            >
              <X size={20} />
            </button>
            <SidebarBody collapsed={false} onNavigate={onClose} showCollapseToggle={false} />
          </aside>
        </div>
      )}
    </>
  );
}
