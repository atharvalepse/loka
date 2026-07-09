import { CheckCircle2, Circle, Flag, Megaphone, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import {
  Badge,
  EmptyState,
  ErrorState,
  MeterBar,
  NoAccount,
  Section,
  SkeletonCard,
} from "../../components/ui";
import { PageHeader } from "../../layout/PageHeader";
import {
  addCampaignTask,
  deleteCampaign,
  getCampaigns,
  updateCampaignTask,
  type Campaign,
} from "../../lib/api";
import { fmtDate, fmtNum } from "../../lib/format";
import { platformMeta, type ToneKey } from "../../lib/labels";
import { usePolitician } from "../../lib/PoliticianContext";
import { useToast } from "../../lib/toast";
import { useData } from "../../lib/useData";
import { CampaignModal } from "./CampaignModal";

const STATUS_TONE: Record<string, ToneKey> = {
  draft: "neutral",
  active: "positive",
  paused: "warn",
  completed: "inverse",
};

export default function CampaignsPage() {
  const { selected } = usePolitician();
  const toast = useToast();
  const { data, loading, error, reload } = useData(() => getCampaigns(selected!.id), selected?.id);
  const [editing, setEditing] = useState<Campaign | null | "new">(null);

  const header = (
    <PageHeader
      title="Campaigns"
      subtitle="Plan drives with goals, budget, audience and timeline — ROI is computed from live data."
      actions={
        selected ? (
          <button onClick={() => setEditing("new")} className="btn-dark">
            <Plus size={15} /> New campaign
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
  if (loading && !data)
    return (
      <div className="space-y-5">
        {header}
        <SkeletonCard lines={6} />
        <SkeletonCard lines={6} />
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

      {data.length === 0 ? (
        <EmptyState
          icon={Megaphone}
          title="No campaigns yet"
          hint="Create your first drive — goals, budget, audience and platforms in one place."
          action={
            <button onClick={() => setEditing("new")} className="btn-dark">
              <Plus size={15} /> New campaign
            </button>
          }
        />
      ) : (
        data.map((c) => (
          <CampaignCard
            key={c.id}
            campaign={c}
            politicianId={selected.id}
            onEdit={() => setEditing(c)}
            onDelete={async () => {
              if (!window.confirm(`Delete campaign “${c.name}”? This cannot be undone.`)) return;
              try {
                await deleteCampaign(selected.id, c.id);
                toast.push("Campaign deleted", "success");
                reload();
              } catch (e) {
                toast.push(String(e instanceof Error ? e.message : e), "error");
              }
            }}
            onChanged={reload}
          />
        ))
      )}

      {editing && (
        <CampaignModal
          politicianId={selected.id}
          campaign={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
        />
      )}
    </div>
  );
}

function CampaignCard({
  campaign: c,
  politicianId,
  onEdit,
  onDelete,
  onChanged,
}: {
  campaign: Campaign;
  politicianId: number;
  onEdit: () => void;
  onDelete: () => void;
  onChanged: () => void;
}) {
  const toast = useToast();
  const [newTask, setNewTask] = useState("");
  const a = c.analytics;

  async function toggleTask(taskId: number, done: boolean) {
    try {
      await updateCampaignTask(politicianId, c.id, taskId, { status: done ? "todo" : "done" });
      onChanged();
    } catch (e) {
      toast.push(String(e instanceof Error ? e.message : e), "error");
    }
  }

  async function addTask(e: React.FormEvent) {
    e.preventDefault();
    if (!newTask.trim()) return;
    try {
      await addCampaignTask(politicianId, c.id, { title: newTask.trim() });
      setNewTask("");
      onChanged();
    } catch (err) {
      toast.push(String(err instanceof Error ? err.message : err), "error");
    }
  }

  return (
    <Section
      title={
        <span className="flex items-center gap-2.5">
          <span
            className="h-3 w-3 rounded-full"
            style={{ background: c.color ?? "rgb(var(--c-pulse))" }}
          />
          {c.name}
          <Badge tone={STATUS_TONE[c.status] ?? "neutral"}>{c.status}</Badge>
        </span>
      }
      action={
        <span className="flex items-center gap-1">
          <button
            onClick={onEdit}
            aria-label={`Edit ${c.name}`}
            className="flex h-8 w-8 items-center justify-center rounded-full text-mocha transition hover:bg-surface2 hover:text-ink"
          >
            <Pencil size={14} />
          </button>
          <button
            onClick={onDelete}
            aria-label={`Delete ${c.name}`}
            className="flex h-8 w-8 items-center justify-center rounded-full text-mocha transition hover:bg-coral/10 hover:text-coral"
          >
            <Trash2 size={14} />
          </button>
        </span>
      }
    >
      {c.goal && <p className="t-subhead -mt-1 mb-4">{c.goal}</p>}

      <div className="grid gap-5 lg:grid-cols-3">
        {/* Overview + meters */}
        <div className="space-y-3.5">
          <div className="t-caption">
            {fmtDate(c.start_date)} – {fmtDate(c.end_date)}
            {c.platforms.length > 0 && (
              <span> · {c.platforms.map((p) => platformMeta(p).label).join(", ")}</span>
            )}
          </div>
          <MeterBar label="Timeline" value={a.progress_pct} display={`${a.progress_pct}%`} />
          <MeterBar
            label={`Budget · ₹${fmtNum(c.budget_spent)} of ₹${fmtNum(c.budget_total)}`}
            value={a.budget_used_pct}
            display={`${a.budget_used_pct}%`}
            colorClass={a.budget_used_pct > 90 ? "bg-coral" : "bg-leaf"}
          />
          {(c.audience.segments?.length || c.topics.length) > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {(c.audience.segments ?? []).map((s) => (
                <Badge key={s} tone="neutral">
                  {s}
                </Badge>
              ))}
              {c.topics.map((t) => (
                <Badge key={t} tone="accent">
                  #{t}
                </Badge>
              ))}
            </div>
          )}
        </div>

        {/* Computed analytics */}
        <div className="panel grid grid-cols-2 gap-3 p-4">
          <Stat label="Mentions in window" value={fmtNum(a.mentions)} />
          <Stat label="On-topic mentions" value={fmtNum(a.topic_mentions)} />
          <Stat label="Avg sentiment" value={`${a.avg_sentiment}/100`} />
          <Stat
            label="ROI (mentions/₹1k)"
            value={a.roi_mentions_per_1k == null ? "—" : String(a.roi_mentions_per_1k)}
          />
          <Stat label="Content items" value={fmtNum(a.content_items)} />
          <Stat label="Tasks done" value={`${a.tasks_done}/${a.tasks_total}`} />
        </div>

        {/* Tasks + milestones */}
        <div>
          <div className="t-label mb-2">Tasks & milestones</div>
          <ul className="space-y-1.5">
            {c.tasks.map((t) => (
              <li key={t.id}>
                <button
                  onClick={() => toggleTask(t.id, t.status === "done")}
                  className="flex w-full items-start gap-2 rounded-lg px-1.5 py-1 text-left text-sm transition hover:bg-surface2/50"
                >
                  {t.status === "done" ? (
                    <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-leaf" />
                  ) : (
                    <Circle size={16} className="mt-0.5 shrink-0 text-clay" />
                  )}
                  <span
                    className={`min-w-0 flex-1 ${
                      t.status === "done" ? "text-mocha line-through" : "text-ink"
                    }`}
                  >
                    {t.title}
                    {t.is_milestone && (
                      <Flag size={12} className="ml-1.5 inline text-pulse" aria-label="Milestone" />
                    )}
                  </span>
                  {t.due_date && <span className="t-caption shrink-0">{fmtDate(t.due_date)}</span>}
                </button>
              </li>
            ))}
            {c.tasks.length === 0 && (
              <li className="t-body-sm text-mocha">No tasks yet — add the first one below.</li>
            )}
          </ul>
          <form onSubmit={addTask} className="mt-2 flex gap-2">
            <label htmlFor={`task-${c.id}`} className="sr-only">
              New task
            </label>
            <input
              id={`task-${c.id}`}
              value={newTask}
              onChange={(e) => setNewTask(e.target.value)}
              placeholder="Add a task…"
              className="input min-w-0 flex-1 !py-1.5 text-sm"
            />
            <button
              type="submit"
              disabled={!newTask.trim()}
              aria-label="Add task"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-inverse text-onInverse disabled:opacity-40"
            >
              <Plus size={15} />
            </button>
          </form>
        </div>
      </div>
    </Section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="t-data text-lg leading-none text-ink">{value}</div>
      <div className="t-caption mt-1">{label}</div>
    </div>
  );
}
