import { Bell, BellOff } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  getNotifications,
  markNotificationsRead,
  type AppNotification,
} from "../lib/api";
import { timeAgo } from "../lib/format";
import type { ToneKey } from "../lib/labels";
import { tone } from "../lib/labels";
import { usePolitician } from "../lib/PoliticianContext";

const KIND_TONE: Record<string, ToneKey> = {
  approval: "warn",
  publishing: "accent",
  automation: "neutral",
  report: "positive",
  team: "neutral",
  system: "inverse",
};

export function NotificationsBell() {
  const { selected } = usePolitician();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!selected) return;
    let alive = true;
    const load = () =>
      getNotifications(selected.id)
        .then((d) => {
          if (!alive) return;
          setItems(d.items);
          setUnread(d.unread);
        })
        .catch(() => {});
    load();
    const t = setInterval(load, 60000); // light polling for fresh events
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [selected]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const markAllRead = async () => {
    if (!selected) return;
    const page = await markNotificationsRead(selected.id).catch(() => null);
    if (page) {
      setItems(page.items);
      setUnread(page.unread);
    }
  };

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label={unread > 0 ? `Notifications (${unread} unread)` : "Notifications"}
        className="relative flex h-10 w-10 items-center justify-center rounded-full border border-line bg-surface text-mocha shadow-soft transition hover:text-ink"
      >
        <Bell size={18} />
        {unread > 0 && (
          <>
            <span className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full bg-coral" />
            <span className="absolute right-1.5 top-1.5 h-2.5 w-2.5 animate-pulse-ring rounded-full bg-coral" />
          </>
        )}
      </button>

      {open && (
        <div className="glass-panel absolute right-0 top-12 z-50 w-[min(360px,calc(100vw-2rem))] animate-slide-down overflow-hidden rounded-2xl shadow-lift">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="section-title text-[0.95rem]">Notifications</span>
              {unread > 0 && <span className="chip bg-coral/15 text-coral">{unread} new</span>}
            </div>
            {unread > 0 && (
              <button onClick={markAllRead} className="t-label text-pulse transition hover:text-ink">
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-[60vh] overflow-y-auto">
            {items.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-leaf/15 text-leaf">
                  <BellOff size={20} />
                </span>
                <p className="t-body-sm text-mocha">You're all caught up.</p>
              </div>
            ) : (
              <ul>
                {items.slice(0, 8).map((n) => (
                  <li
                    key={n.id}
                    className={`flex gap-3 border-b border-line/60 px-4 py-3 last:border-0 ${
                      n.read ? "opacity-60" : ""
                    }`}
                  >
                    <span
                      className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${tone(KIND_TONE[n.kind] ?? "neutral").dot}`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="t-body-sm font-semibold text-ink">{n.title}</div>
                      {n.body && <div className="t-caption mt-0.5 line-clamp-2">{n.body}</div>}
                      <div className="t-caption mt-1 text-clay">{timeAgo(n.created_at)}</div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <Link
            to="/notifications"
            onClick={() => setOpen(false)}
            className="block border-t border-line px-4 py-3 text-center t-label text-pulse transition hover:text-ink"
          >
            View all notifications
          </Link>
        </div>
      )}
    </div>
  );
}
