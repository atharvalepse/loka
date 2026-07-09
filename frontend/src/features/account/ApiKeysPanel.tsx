import { Copy, KeySquare, Plus } from "lucide-react";
import { useState } from "react";
import { Badge, EmptyState, ErrorState, Section, SkeletonCard } from "../../components/ui";
import { createApiKey, getApiKeys, revokeApiKey, type ApiKeyCreated } from "../../lib/api";
import { fmtDate, timeAgo } from "../../lib/format";
import { useToast } from "../../lib/toast";
import { useData } from "../../lib/useData";

export function ApiKeysPanel() {
  const toast = useToast();
  const { data, loading, error, reload } = useData(() => getApiKeys(), "api-keys");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<ApiKeyCreated | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      setCreated(await createApiKey(name.trim()));
      setName("");
      reload();
    } catch (err) {
      toast.push(String(err instanceof Error ? err.message : err), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <Section
        title={
          <span className="flex items-center gap-2">
            <KeySquare size={17} className="text-pulse" /> Create a key
          </span>
        }
      >
        <p className="t-body-sm mb-3 text-coffee">
          API keys grant programmatic access to your workspace data. The full key is shown exactly
          once — store it somewhere safe.
        </p>
        <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
          <div className="min-w-0 flex-1 sm:max-w-xs">
            <label htmlFor="key-name" className="t-label mb-1.5 block">
              Key name
            </label>
            <input
              id="key-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="input w-full"
              placeholder="e.g. Zapier integration"
            />
          </div>
          <button type="submit" disabled={busy || !name.trim()} className="btn-dark disabled:opacity-40">
            <Plus size={15} /> {busy ? "Creating…" : "Create key"}
          </button>
        </form>

        {created && (
          <div className="mt-4 rounded-xl border border-pulse/30 bg-pulse/10 p-3.5">
            <div className="t-label mb-1.5">Copy your new key now — it won't be shown again</div>
            <div className="flex items-center gap-2">
              <code className="min-w-0 flex-1 break-all rounded-lg bg-surface2 px-2.5 py-1.5 text-xs text-ink">
                {created.key}
              </code>
              <button
                onClick={() => {
                  navigator.clipboard?.writeText(created.key);
                  toast.push("API key copied", "success");
                }}
                aria-label="Copy API key"
                className="btn-ghost !px-3 !py-2"
              >
                <Copy size={14} />
              </button>
            </div>
          </div>
        )}
      </Section>

      <Section title="Your keys">
        {loading && !data && <SkeletonCard lines={3} className="border-0 shadow-none" />}
        {error && <ErrorState message={error} onRetry={reload} />}
        {data &&
          (data.length === 0 ? (
            <EmptyState
              icon={KeySquare}
              title="No API keys"
              hint="Create one above to integrate LOKA with external tools."
              className="border-0 shadow-none"
            />
          ) : (
            <ul className="divide-y divide-line/60">
              {data.map((k) => (
                <li key={k.id} className="flex flex-wrap items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                      {k.name}
                      {k.revoked && <Badge tone="negative">revoked</Badge>}
                    </div>
                    <div className="t-caption">
                      <code>{k.prefix}…</code> · created {fmtDate(k.created_at)}
                      {k.last_used_at && <> · last used {timeAgo(k.last_used_at)}</>}
                    </div>
                  </div>
                  {!k.revoked && (
                    <button
                      onClick={async () => {
                        if (!window.confirm(`Revoke “${k.name}”? Integrations using it will stop working.`))
                          return;
                        try {
                          await revokeApiKey(k.id);
                          toast.push("Key revoked", "success");
                          reload();
                        } catch (e) {
                          toast.push(String(e instanceof Error ? e.message : e), "error");
                        }
                      }}
                      className="btn-ghost !px-3 !py-1.5 text-xs text-coral"
                    >
                      Revoke
                    </button>
                  )}
                </li>
              ))}
            </ul>
          ))}
      </Section>
    </div>
  );
}
