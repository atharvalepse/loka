import { Link2, Plus, RefreshCw, Unplug } from "lucide-react";
import { useMemo, useState } from "react";
import {
  Badge,
  ErrorState,
  MeterBar,
  Modal,
  NoAccount,
  Section,
  SkeletonCard,
} from "../../components/ui";
import { PageHeader } from "../../layout/PageHeader";
import {
  connectAccount,
  disconnectAccount,
  getConnections,
  getProviders,
  runHealthCheck,
  type Provider,
  type SocialAccount,
} from "../../lib/api";
import { fmtNum, timeAgo } from "../../lib/format";
import { platformMeta, type ToneKey } from "../../lib/labels";
import { usePolitician } from "../../lib/PoliticianContext";
import { useToast } from "../../lib/toast";
import { useData } from "../../lib/useData";

const STATUS_TONE: Record<string, ToneKey> = {
  connected: "positive",
  expiring: "warn",
  error: "negative",
  disconnected: "neutral",
};

export default function ConnectionsPage() {
  const { selected } = usePolitician();
  const toast = useToast();
  const providers = useData(() => getProviders(), "static");
  const accounts = useData(() => getConnections(selected!.id), selected?.id);
  const [connectFor, setConnectFor] = useState<Provider | null>(null);
  const [checking, setChecking] = useState(false);

  const byPlatform = useMemo(() => {
    const map = new Map<string, SocialAccount[]>();
    for (const a of accounts.data ?? []) {
      if (a.status === "disconnected") continue;
      map.set(a.platform, [...(map.get(a.platform) ?? []), a]);
    }
    return map;
  }, [accounts.data]);

  const header = (
    <PageHeader
      title="Connections"
      subtitle="Link every listening and publishing channel — health is monitored continuously."
      actions={
        selected ? (
          <button
            onClick={async () => {
              setChecking(true);
              try {
                await runHealthCheck(selected.id);
                accounts.reload();
                toast.push("Health check complete", "success");
              } catch (e) {
                toast.push(`Health check failed: ${e instanceof Error ? e.message : e}`, "error");
              } finally {
                setChecking(false);
              }
            }}
            disabled={checking}
            className="btn-ghost disabled:opacity-50"
          >
            <RefreshCw size={14} className={checking ? "animate-spin" : ""} /> Check health
          </button>
        ) : undefined
      }
    />
  );

  if (!selected)
    return (
      <>
        {header}
        <NoAccount />
      </>
    );
  if (accounts.loading && !accounts.data)
    return (
      <div className="space-y-5">
        {header}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <SkeletonCard lines={3} />
          <SkeletonCard lines={3} />
          <SkeletonCard lines={3} />
        </div>
      </div>
    );
  if (accounts.error)
    return (
      <>
        {header}
        <ErrorState message={accounts.error} onRetry={accounts.reload} />
      </>
    );

  const connectedCount = [...byPlatform.values()].flat().length;

  return (
    <div className="space-y-5">
      {header}

      <div className="t-body-sm text-mocha">
        {connectedCount} account{connectedCount === 1 ? "" : "s"} connected across{" "}
        {byPlatform.size} platform{byPlatform.size === 1 ? "" : "s"}. Demo mode links instantly;
        live OAuth uses each provider's flow without any code changes.
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {(providers.data ?? []).map((p) => {
          const linked = byPlatform.get(p.platform) ?? [];
          return (
            <Section
              key={p.platform}
              title={
                <span className="flex items-center gap-2">
                  <span className={`h-2.5 w-2.5 rounded-full ${platformMeta(p.platform).dot}`} />
                  {p.label}
                </span>
              }
              action={
                <button
                  onClick={() => setConnectFor(p)}
                  aria-label={`Connect ${p.label}`}
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-line text-mocha transition hover:border-pulse/40 hover:text-pulse"
                >
                  <Plus size={15} />
                </button>
              }
              className="!p-5"
            >
              {linked.length === 0 ? (
                <p className="t-body-sm text-mocha">Not connected.</p>
              ) : (
                <ul className="space-y-3.5">
                  {linked.map((a) => (
                    <li key={a.id}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-semibold text-ink">@{a.handle}</span>
                        <Badge tone={STATUS_TONE[a.status] ?? "neutral"}>{a.status}</Badge>
                      </div>
                      <div className="t-caption mt-0.5 flex items-center justify-between">
                        <span>{fmtNum(a.followers)} followers</span>
                        {a.last_synced_at && <span>synced {timeAgo(a.last_synced_at)}</span>}
                      </div>
                      <div className="mt-2">
                        <MeterBar
                          label="token health"
                          value={a.health}
                          display={`${a.health}%`}
                          colorClass={a.health >= 60 ? "bg-leaf" : "bg-coral"}
                        />
                      </div>
                      <button
                        onClick={async () => {
                          try {
                            await disconnectAccount(selected.id, a.id);
                            accounts.reload();
                            toast.push(`Disconnected @${a.handle}`, "success");
                          } catch (e) {
                            toast.push(String(e instanceof Error ? e.message : e), "error");
                          }
                        }}
                        className="t-caption mt-2 flex items-center gap-1 text-mocha transition hover:text-coral"
                      >
                        <Unplug size={12} /> Disconnect
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Section>
          );
        })}
      </div>

      {connectFor && (
        <ConnectModal
          provider={connectFor}
          politicianId={selected.id}
          onDone={() => {
            setConnectFor(null);
            accounts.reload();
          }}
          onClose={() => setConnectFor(null)}
        />
      )}
    </div>
  );
}

function ConnectModal({
  provider,
  politicianId,
  onDone,
  onClose,
}: {
  provider: Provider;
  politicianId: number;
  onDone: () => void;
  onClose: () => void;
}) {
  const toast = useToast();
  const [handle, setHandle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!handle.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await connectAccount(politicianId, provider.platform, handle);
      toast.push(`${provider.label} connected`, "success");
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title={`Connect ${provider.label}`}
      icon={<Link2 size={18} className="text-pulse" />}
      onClose={onClose}
    >
      <form onSubmit={submit} className="space-y-3">
        <div>
          <label htmlFor="handle" className="t-label mb-1.5 block">
            Account handle
          </label>
          <input
            id="handle"
            value={handle}
            onChange={(e) => setHandle(e.target.value)}
            placeholder="e.g. demonetaji"
            className="input w-full"
          />
          <p className="t-caption mt-1.5">
            Demo mode connects instantly with synthetic metrics. With provider credentials
            configured, this launches the {provider.label} OAuth flow instead.
          </p>
        </div>
        {error && (
          <p role="alert" className="rounded-xl bg-coral/10 p-3 t-body-sm text-coral">
            {error}
          </p>
        )}
        <button type="submit" disabled={busy || !handle.trim()} className="btn-dark disabled:opacity-40">
          {busy ? "Connecting…" : "Connect account"}
        </button>
      </form>
    </Modal>
  );
}
