import { Bell, Monitor, Moon, ShieldQuestion, Sun } from "lucide-react";
import { Link } from "react-router-dom";
import { ErrorState, Section, SkeletonCard } from "../../components/ui";
import { getPreferences, updatePreferences } from "../../lib/api";
import { type Theme, useTheme } from "../../lib/ThemeContext";
import { useToast } from "../../lib/toast";
import { useData } from "../../lib/useData";

const NOTIFICATION_LABELS: Record<string, string> = {
  crisis_alerts: "Crisis & spike alerts",
  approvals: "Approval requests",
  publishing: "Publishing results",
  weekly_report: "Weekly analytics report",
  product_updates: "Product updates",
};
const PRIVACY_LABELS: Record<string, string> = {
  share_analytics: "Share anonymised analytics to improve LOKA",
  public_profile: "Make my profile visible to other workspaces",
};

export function PreferencesPanel() {
  const toast = useToast();
  const { theme, setTheme } = useTheme();
  const { data, loading, error, reload } = useData(() => getPreferences(), "prefs");

  if (loading && !data) return <SkeletonCard lines={6} />;
  if (error || !data) return <ErrorState message={error} onRetry={reload} />;

  async function toggle(group: "notifications" | "privacy", key: string, value: boolean) {
    try {
      await updatePreferences({ [group]: { [key]: value } });
      reload();
    } catch (e) {
      toast.push(String(e instanceof Error ? e.message : e), "error");
    }
  }

  const themeOptions: { key: Theme; label: string; icon: typeof Sun }[] = [
    { key: "dark", label: "Dark", icon: Moon },
    { key: "light", label: "Light", icon: Sun },
  ];

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Section
        title={
          <span className="flex items-center gap-2">
            <Bell size={17} className="text-pulse" /> Notifications
          </span>
        }
      >
        <ul className="divide-y divide-line/60">
          {Object.entries(data.notifications).map(([key, value]) => (
            <PrefRow
              key={key}
              id={`notif-${key}`}
              label={NOTIFICATION_LABELS[key] ?? key.replace(/_/g, " ")}
              checked={value}
              onChange={(v) => toggle("notifications", key, v)}
            />
          ))}
        </ul>
      </Section>

      <div className="space-y-4">
        <Section
          title={
            <span className="flex items-center gap-2">
              <ShieldQuestion size={17} className="text-pulse" /> Privacy
            </span>
          }
        >
          <ul className="divide-y divide-line/60">
            {Object.entries(data.privacy).map(([key, value]) => (
              <PrefRow
                key={key}
                id={`priv-${key}`}
                label={PRIVACY_LABELS[key] ?? key.replace(/_/g, " ")}
                checked={value}
                onChange={(v) => toggle("privacy", key, v)}
              />
            ))}
          </ul>
        </Section>

        <Section title="Appearance">
          <div className="grid grid-cols-2 gap-3">
            {themeOptions.map((opt) => {
              const Icon = opt.icon;
              const active = theme === opt.key;
              return (
                <button
                  key={opt.key}
                  onClick={() => setTheme(opt.key)}
                  aria-pressed={active}
                  className={`flex items-center gap-3 rounded-xl border p-3 text-left transition ${
                    active
                      ? "border-pulse/50 bg-pulse/10 text-ink shadow-soft"
                      : "border-line bg-surface2/40 text-coffee hover:text-ink"
                  }`}
                >
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-lg ${
                      active ? "bg-pulse/15 text-pulse" : "bg-surface2 text-mocha"
                    }`}
                  >
                    <Icon size={17} />
                  </span>
                  <span className="text-sm font-semibold">{opt.label}</span>
                  {active && <span className="ml-auto h-2 w-2 rounded-full bg-pulse" />}
                </button>
              );
            })}
          </div>
          <div className="mt-3 flex items-center gap-2 t-caption">
            <Monitor size={13} /> Press{" "}
            <kbd className="rounded border border-line bg-surface2/60 px-1">⌘K</kbd> anywhere to
            jump or switch theme.
          </div>
        </Section>

        <Section title="Data source">
          <p className="t-body-sm text-coffee">
            Running in demo mode with synthetic data. Link real accounts on the Connections page.
          </p>
          <div className="mt-3 flex gap-2.5">
            <Link to="/connections" className="btn-dark">
              Open Connections
            </Link>
            <Link to="/note" className="btn-ghost">
              Log ground report
            </Link>
          </div>
        </Section>
      </div>
    </div>
  );
}

function PrefRow({
  id,
  label,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <li className="flex items-center justify-between gap-3 py-3">
      <label htmlFor={id} className="t-body-sm cursor-pointer text-ink">
        {label}
      </label>
      <button
        id={id}
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition ${
          checked ? "bg-leaf" : "bg-surface2"
        }`}
      >
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
            checked ? "left-[22px]" : "left-0.5"
          }`}
        />
      </button>
    </li>
  );
}
