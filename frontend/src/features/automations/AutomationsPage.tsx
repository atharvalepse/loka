import { Play, Plus, Trash2, Workflow } from "lucide-react";
import { useState } from "react";
import {
  Badge,
  EmptyState,
  ErrorState,
  NoAccount,
  Section,
  SkeletonCard,
} from "../../components/ui";
import { PageHeader } from "../../layout/PageHeader";
import {
  createAutomation,
  deleteAutomation,
  getAutomations,
  getRecipes,
  runAutomation,
  updateAutomation,
  type Automation,
} from "../../lib/api";
import { timeAgo } from "../../lib/format";
import { usePolitician } from "../../lib/PoliticianContext";
import { useToast } from "../../lib/toast";
import { useData } from "../../lib/useData";

const SCHEDULES = ["daily", "weekly", "monthly", "manual"];

export default function AutomationsPage() {
  const { selected } = usePolitician();
  const toast = useToast();
  const recipes = useData(() => getRecipes(), "static");
  const { data, loading, error, reload } = useData(
    () => getAutomations(selected!.id),
    selected?.id,
  );

  const configuredKinds = new Set((data ?? []).map((a) => a.kind));
  const available = (recipes.data ?? []).filter((r) => !configuredKinds.has(r.kind));

  const header = (
    <PageHeader
      title="Automations"
      subtitle="AI recipes that run on a schedule — content plans, reports and reply drafts, hands-free."
    />
  );

  if (!selected)
    return (
      <>
        {header}
        <NoAccount />
      </>
    );
  if (loading && !data)
    return (
      <div className="space-y-5">
        {header}
        <SkeletonCard lines={4} />
        <SkeletonCard lines={4} />
      </div>
    );
  if (error || !data)
    return (
      <>
        {header}
        <ErrorState message={error} onRetry={reload} />
      </>
    );

  return (
    <div className="space-y-5">
      {header}

      {data.length === 0 && available.length === 0 ? (
        <EmptyState icon={Workflow} title="No recipes available" />
      ) : (
        <>
          {data.map((a) => (
            <AutomationCard
              key={a.id}
              automation={a}
              politicianId={selected.id}
              onChanged={reload}
            />
          ))}

          {available.length > 0 && (
            <Section title="Add an automation">
              <div className="grid gap-3 sm:grid-cols-3">
                {available.map((r) => (
                  <button
                    key={r.kind}
                    onClick={async () => {
                      try {
                        await createAutomation(selected.id, { kind: r.kind });
                        toast.push(`“${r.label}” added`, "success");
                        reload();
                      } catch (e) {
                        toast.push(String(e instanceof Error ? e.message : e), "error");
                      }
                    }}
                    className="panel flex items-center gap-3 p-4 text-left transition hover:-translate-y-0.5 hover:shadow-soft"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-pulse/15 text-pulse">
                      <Plus size={16} />
                    </span>
                    <span className="text-sm font-semibold text-ink">{r.label}</span>
                  </button>
                ))}
              </div>
            </Section>
          )}
        </>
      )}
    </div>
  );
}

function AutomationCard({
  automation: a,
  politicianId,
  onChanged,
}: {
  automation: Automation;
  politicianId: number;
  onChanged: () => void;
}) {
  const toast = useToast();
  const [running, setRunning] = useState(false);

  async function act(fn: () => Promise<unknown>, message?: string) {
    try {
      await fn();
      if (message) toast.push(message, "success");
      onChanged();
    } catch (e) {
      toast.push(String(e instanceof Error ? e.message : e), "error");
    }
  }

  return (
    <Section
      title={
        <span className="flex items-center gap-2.5">
          {a.name}
          <Badge tone={a.enabled ? "positive" : "neutral"}>
            {a.enabled ? "enabled" : "paused"}
          </Badge>
        </span>
      }
      action={
        <span className="flex items-center gap-2">
          {/* Enable toggle */}
          <button
            role="switch"
            aria-checked={a.enabled}
            aria-label={`${a.enabled ? "Disable" : "Enable"} ${a.name}`}
            onClick={() =>
              act(() => updateAutomation(politicianId, a.id, { enabled: !a.enabled }))
            }
            className={`relative h-6 w-11 rounded-full transition ${
              a.enabled ? "bg-leaf" : "bg-surface2"
            }`}
          >
            <span
              className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
                a.enabled ? "left-[22px]" : "left-0.5"
              }`}
            />
          </button>
          <button
            onClick={async () => {
              setRunning(true);
              await act(() => runAutomation(politicianId, a.id), "Run complete");
              setRunning(false);
            }}
            disabled={running}
            className="btn-ghost !px-3 !py-1.5 text-xs disabled:opacity-50"
          >
            <Play size={12} /> {running ? "Running…" : "Run now"}
          </button>
          <button
            onClick={() => {
              if (!window.confirm(`Remove automation “${a.name}”?`)) return;
              act(() => deleteAutomation(politicianId, a.id), "Automation removed");
            }}
            aria-label={`Delete ${a.name}`}
            className="flex h-8 w-8 items-center justify-center rounded-full text-mocha transition hover:bg-coral/10 hover:text-coral"
          >
            <Trash2 size={14} />
          </button>
        </span>
      }
    >
      <div className="flex flex-wrap items-center gap-3 t-body-sm text-coffee">
        <label htmlFor={`sched-${a.id}`} className="t-label">
          Runs
        </label>
        <select
          id={`sched-${a.id}`}
          value={a.schedule}
          onChange={(e) => act(() => updateAutomation(politicianId, a.id, { schedule: e.target.value }))}
          className="input !py-1.5 text-sm capitalize"
        >
          {SCHEDULES.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        {a.last_run_at && <span className="t-caption">Last run {timeAgo(a.last_run_at)}</span>}
      </div>

      {a.last_runs.length > 0 && (
        <div className="mt-4">
          <div className="t-label mb-2">Recent runs</div>
          <ul className="space-y-1.5">
            {a.last_runs.map((r) => (
              <li key={r.id} className="panel flex items-start gap-2.5 px-3 py-2 text-sm">
                <Badge tone={r.status === "success" ? "positive" : "negative"}>{r.status}</Badge>
                <span className="min-w-0 flex-1 text-coffee">{r.detail ?? "—"}</span>
                <span className="t-caption shrink-0">{timeAgo(r.created_at)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Section>
  );
}
