import { CalendarPlus, ChevronLeft, ChevronRight, Plus, Sparkles, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { Badge, EmptyState, ErrorState, Modal, SegTabs, SkeletonCard } from "../../components/ui";
import {
  createPlanItem,
  deletePlanItem,
  generateContentPlan,
  getContentPlan,
  updatePlanItem,
  type PlanItem,
} from "../../lib/api";
import { fmtDate } from "../../lib/format";
import type { ToneKey } from "../../lib/labels";
import { useToast } from "../../lib/toast";
import { useData } from "../../lib/useData";

const VIEWS = [
  { key: "month", label: "Month" },
  { key: "agenda", label: "Agenda" },
  { key: "board", label: "Board" },
] as const;
type ViewKey = (typeof VIEWS)[number]["key"];

const CHANNELS: Record<string, { label: string; dot: string }> = {
  instagram: { label: "Instagram", dot: "bg-coral" },
  facebook: { label: "Facebook", dot: "bg-[#4267B2]" },
  x: { label: "X", dot: "bg-mocha" },
  field_visit: { label: "Field visit", dot: "bg-leaf" },
  press: { label: "Press", dot: "bg-pulse" },
};

// Publishing workflow columns (board view) + status metadata.
const STATUS_META: Record<string, { label: string; tone: ToneKey }> = {
  draft: { label: "Draft", tone: "neutral" },
  pending_approval: { label: "Awaiting approval", tone: "warn" },
  planned: { label: "Scheduled", tone: "accent" },
  done: { label: "Published", tone: "positive" },
  failed: { label: "Failed", tone: "negative" },
  skipped: { label: "Skipped", tone: "neutral" },
};
const BOARD_COLUMNS = ["draft", "pending_approval", "planned", "done"] as const;
// Allowed forward transitions when dragging between board columns.
const TRANSITIONS: Record<string, string[]> = {
  draft: ["pending_approval", "planned"],
  pending_approval: ["draft", "planned"],
  planned: ["draft", "pending_approval", "done", "failed"],
  done: [],
  failed: ["planned", "draft"],
  skipped: ["draft"],
};

/** Smart content planner: AI generation + month/agenda/board views with DnD. */
export function PlannerTool({ id }: { id: number }) {
  const toast = useToast();
  const { data, loading, error, reload } = useData(() => getContentPlan(id), id);
  const [view, setView] = useState<ViewKey>("month");
  const [channelFilter, setChannelFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [weeks, setWeeks] = useState(12);
  const [generating, setGenerating] = useState(false);
  const [creating, setCreating] = useState(false);
  const [monthCursor, setMonthCursor] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });

  const items = useMemo(() => {
    let list = data?.items ?? [];
    if (channelFilter !== "all") list = list.filter((i) => i.channel === channelFilter);
    if (search.trim()) {
      const needle = search.trim().toLowerCase();
      list = list.filter((i) =>
        `${i.title} ${i.topic ?? ""} ${i.body ?? ""}`.toLowerCase().includes(needle),
      );
    }
    return list;
  }, [data, channelFilter, search]);

  async function patch(item: PlanItem, body: Parameters<typeof updatePlanItem>[2], msg?: string) {
    try {
      await updatePlanItem(id, item.id, body);
      if (msg) toast.push(msg, "success");
      reload();
    } catch (e) {
      toast.push(String(e instanceof Error ? e.message : e), "error");
    }
  }

  async function generate() {
    setGenerating(true);
    try {
      await generateContentPlan(id, weeks);
      toast.push("Content plan generated", "success");
      reload();
    } catch (e) {
      toast.push(String(e instanceof Error ? e.message : e), "error");
    } finally {
      setGenerating(false);
    }
  }

  if (loading && !data) return <SkeletonCard lines={10} />;
  if (error) return <ErrorState message={error} onRetry={reload} />;

  return (
    <div className="space-y-4">
      {/* Control bar */}
      <div className="card flex flex-wrap items-center gap-3 p-3">
        <SegTabs tabs={VIEWS} value={view} onChange={setView} />
        <label htmlFor="plan-filter-channel" className="sr-only">
          Filter by channel
        </label>
        <select
          id="plan-filter-channel"
          value={channelFilter}
          onChange={(e) => setChannelFilter(e.target.value)}
          className="input !py-1.5 text-sm"
        >
          <option value="all">All channels</option>
          {Object.entries(CHANNELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </select>
        <label htmlFor="plan-search" className="sr-only">
          Search items
        </label>
        <input
          id="plan-search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search…"
          className="input min-w-0 flex-1 !py-1.5 text-sm sm:max-w-[180px]"
        />
        <div className="ml-auto flex items-center gap-2">
          <button onClick={() => setCreating(true)} className="btn-ghost !py-2">
            <Plus size={14} /> New item
          </button>
          <label htmlFor="plan-weeks" className="sr-only">
            Plan length
          </label>
          <select
            id="plan-weeks"
            value={weeks}
            onChange={(e) => setWeeks(Number(e.target.value))}
            className="input !py-1.5 text-sm"
          >
            <option value={4}>1 month</option>
            <option value={8}>2 months</option>
            <option value={12}>3 months</option>
          </select>
          <button onClick={generate} disabled={generating} className="btn-dark !py-2 disabled:opacity-40">
            <Sparkles size={14} /> {generating ? "Planning…" : "AI generate"}
          </button>
        </div>
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={CalendarPlus}
          title={search || channelFilter !== "all" ? "No items match the filters" : "No plan yet"}
          hint={
            search || channelFilter !== "all"
              ? "Clear the search or channel filter."
              : "Generate an AI plan grounded in live topics, or add items by hand."
          }
        />
      ) : view === "month" ? (
        <MonthView
          items={items}
          cursor={monthCursor}
          setCursor={setMonthCursor}
          onDrop={(item, date) =>
            patch(item, { scheduled_date: date }, `Rescheduled to ${fmtDate(date)}`)
          }
        />
      ) : view === "agenda" ? (
        <AgendaView items={items} onPatch={patch} onDelete={(it) => removeItem(it)} />
      ) : (
        <BoardView items={items} onPatch={patch} />
      )}

      {creating && (
        <NewItemModal
          onClose={() => setCreating(false)}
          onCreate={async (body) => {
            try {
              await createPlanItem(id, body);
              toast.push("Item added", "success");
              setCreating(false);
              reload();
            } catch (e) {
              toast.push(String(e instanceof Error ? e.message : e), "error");
            }
          }}
        />
      )}
    </div>
  );

  async function removeItem(it: PlanItem) {
    if (!window.confirm(`Delete “${it.title}”?`)) return;
    try {
      await deletePlanItem(id, it.id);
      toast.push("Item deleted", "success");
      reload();
    } catch (e) {
      toast.push(String(e instanceof Error ? e.message : e), "error");
    }
  }
}

// ── Item pill (shared by month + board) ─────────────────────────────────────
function ItemPill({ item, draggable = true }: { item: PlanItem; draggable?: boolean }) {
  const ch = CHANNELS[item.channel] ?? { label: item.channel, dot: "bg-mocha" };
  return (
    <div
      draggable={draggable}
      onDragStart={(e) => {
        e.dataTransfer.setData("text/loka-item", String(item.id));
        e.dataTransfer.effectAllowed = "move";
      }}
      title={`${item.title}${item.best_time ? ` · ${item.best_time}` : ""}`}
      className="panel flex cursor-grab items-center gap-1.5 px-2 py-1 text-xs text-ink transition hover:shadow-soft active:cursor-grabbing"
    >
      <span className={`h-2 w-2 shrink-0 rounded-full ${ch.dot}`} />
      <span className="truncate">{item.title}</span>
    </div>
  );
}

// ── Month view ───────────────────────────────────────────────────────────────
function MonthView({
  items,
  cursor,
  setCursor,
  onDrop,
}: {
  items: PlanItem[];
  cursor: Date;
  setCursor: (d: Date) => void;
  onDrop: (item: PlanItem, isoDate: string) => void;
}) {
  const byDate = useMemo(() => {
    const map = new Map<string, PlanItem[]>();
    for (const it of items) map.set(it.scheduled_date, [...(map.get(it.scheduled_date) ?? []), it]);
    return map;
  }, [items]);
  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const firstWeekday = (new Date(year, month, 1).getDay() + 6) % 7; // Mon=0
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const todayIso = new Date().toISOString().slice(0, 10);
  const cells: (string | null)[] = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, d) => {
      const day = d + 1;
      return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }),
  ];

  return (
    <div className="card p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="t-h3">
          {cursor.toLocaleDateString([], { month: "long", year: "numeric" })}
        </h3>
        <span className="flex gap-1">
          <button
            onClick={() => setCursor(new Date(year, month - 1, 1))}
            aria-label="Previous month"
            className="flex h-8 w-8 items-center justify-center rounded-full text-mocha transition hover:bg-surface2 hover:text-ink"
          >
            <ChevronLeft size={16} />
          </button>
          <button
            onClick={() => setCursor(new Date(year, month + 1, 1))}
            aria-label="Next month"
            className="flex h-8 w-8 items-center justify-center rounded-full text-mocha transition hover:bg-surface2 hover:text-ink"
          >
            <ChevronRight size={16} />
          </button>
        </span>
      </div>

      <div className="grid grid-cols-7 gap-1">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
          <div key={d} className="t-label pb-1 text-center">
            {d}
          </div>
        ))}
        {cells.map((iso, i) => (
          <div
            key={i}
            onDragOver={(e) => {
              if (iso) e.preventDefault();
            }}
            onDrop={(e) => {
              if (!iso) return;
              e.preventDefault();
              const itemId = Number(e.dataTransfer.getData("text/loka-item"));
              const item = byId.get(itemId);
              if (item && item.scheduled_date !== iso) onDrop(item, iso);
            }}
            className={`min-h-[92px] rounded-lg border p-1.5 ${
              iso
                ? iso === todayIso
                  ? "border-pulse/40 bg-pulse/5"
                  : "border-line/60 bg-surface2/20"
                : "border-transparent"
            }`}
          >
            {iso && (
              <>
                <div className={`t-caption mb-1 ${iso === todayIso ? "font-bold text-pulse" : ""}`}>
                  {Number(iso.slice(8))}
                </div>
                <div className="space-y-1">
                  {(byDate.get(iso) ?? []).slice(0, 3).map((it) => (
                    <ItemPill key={it.id} item={it} />
                  ))}
                  {(byDate.get(iso)?.length ?? 0) > 3 && (
                    <div className="t-caption pl-1">+{(byDate.get(iso)?.length ?? 0) - 3} more</div>
                  )}
                </div>
              </>
            )}
          </div>
        ))}
      </div>
      <p className="t-caption mt-3">Drag an item onto another day to reschedule it.</p>
    </div>
  );
}

// ── Agenda view ──────────────────────────────────────────────────────────────
function AgendaView({
  items,
  onPatch,
  onDelete,
}: {
  items: PlanItem[];
  onPatch: (item: PlanItem, body: { status?: string }, msg?: string) => void;
  onDelete: (item: PlanItem) => void;
}) {
  const groups = useMemo(() => {
    const map = new Map<string, PlanItem[]>();
    for (const it of [...items].sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date)))
      map.set(it.scheduled_date, [...(map.get(it.scheduled_date) ?? []), it]);
    return [...map.entries()];
  }, [items]);

  return (
    <div className="card divide-y divide-line/60 p-0">
      {groups.map(([date, list]) => (
        <div key={date} className="flex gap-4 px-5 py-4">
          <div className="w-20 shrink-0 pt-0.5">
            <div className="text-sm font-bold text-ink">{fmtDate(date)}</div>
            <div className="t-caption">
              {new Date(date).toLocaleDateString([], { weekday: "short" })}
            </div>
          </div>
          <ul className="min-w-0 flex-1 space-y-2.5">
            {list.map((it) => {
              const ch = CHANNELS[it.channel] ?? { label: it.channel, dot: "bg-mocha" };
              const st = STATUS_META[it.status] ?? STATUS_META.draft;
              return (
                <li key={it.id} className="flex flex-wrap items-center gap-2.5">
                  <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${ch.dot}`} />
                  <span className="min-w-0 flex-1 truncate text-sm text-ink">{it.title}</span>
                  {it.best_time && <span className="t-caption shrink-0">{it.best_time}</span>}
                  <Badge tone={st.tone}>{st.label}</Badge>
                  {it.status === "pending_approval" && (
                    <button
                      onClick={() => onPatch(it, { status: "planned" }, "Approved")}
                      className="chip bg-leaf/15 text-leaf transition hover:bg-leaf hover:text-white"
                    >
                      Approve
                    </button>
                  )}
                  <button
                    onClick={() => onDelete(it)}
                    aria-label={`Delete ${it.title}`}
                    className="text-clay transition hover:text-coral"
                  >
                    <Trash2 size={14} />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

// ── Board (kanban) view ──────────────────────────────────────────────────────
function BoardView({
  items,
  onPatch,
}: {
  items: PlanItem[];
  onPatch: (item: PlanItem, body: { status?: string }, msg?: string) => void;
}) {
  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const [overColumn, setOverColumn] = useState<string | null>(null);

  return (
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
      {BOARD_COLUMNS.map((status) => {
        const st = STATUS_META[status];
        const list = items.filter((i) => i.status === status);
        return (
          <div
            key={status}
            onDragOver={(e) => {
              e.preventDefault();
              setOverColumn(status);
            }}
            onDragLeave={() => setOverColumn((c) => (c === status ? null : c))}
            onDrop={(e) => {
              e.preventDefault();
              setOverColumn(null);
              const item = byId.get(Number(e.dataTransfer.getData("text/loka-item")));
              if (!item || item.status === status) return;
              if (!TRANSITIONS[item.status]?.includes(status)) return;
              onPatch(
                item,
                { status },
                status === "done" ? `“${item.title}” published` : `Moved to ${st.label}`,
              );
            }}
            className={`card min-h-[220px] p-3 transition ${
              overColumn === status ? "border-pulse/50 bg-pulse/5" : ""
            }`}
          >
            <div className="mb-3 flex items-center justify-between px-1">
              <span className="flex items-center gap-2">
                <Badge tone={st.tone}>{st.label}</Badge>
                <span className="t-caption">{list.length}</span>
              </span>
            </div>
            <div className="space-y-2">
              {list.map((it) => {
                const ch = CHANNELS[it.channel] ?? { label: it.channel, dot: "bg-mocha" };
                return (
                  <div
                    key={it.id}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData("text/loka-item", String(it.id));
                      e.dataTransfer.effectAllowed = "move";
                    }}
                    className="panel cursor-grab p-3 transition hover:shadow-soft active:cursor-grabbing"
                  >
                    <div className="text-sm font-medium text-ink">{it.title}</div>
                    <div className="t-caption mt-1.5 flex items-center gap-2">
                      <span className={`h-2 w-2 rounded-full ${ch.dot}`} />
                      {ch.label} · {fmtDate(it.scheduled_date)}
                      {it.topic && <span className="text-pulse">#{it.topic}</span>}
                    </div>
                    {status === "pending_approval" && (
                      <button
                        onClick={() => onPatch(it, { status: "planned" }, "Approved")}
                        className="chip mt-2 bg-leaf/15 text-leaf transition hover:bg-leaf hover:text-white"
                      >
                        Approve
                      </button>
                    )}
                    {status === "planned" && (
                      <button
                        onClick={() => onPatch(it, { status: "done" }, `“${it.title}” published`)}
                        className="chip mt-2 bg-pulse/15 text-pulse transition hover:bg-pulse hover:text-white"
                      >
                        Publish now
                      </button>
                    )}
                    {it.approved_by && status !== "draft" && (
                      <div className="t-caption mt-1.5">approved by {it.approved_by}</div>
                    )}
                  </div>
                );
              })}
              {list.length === 0 && <p className="t-caption px-1 py-4 text-center">Drop items here</p>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ── New item modal ───────────────────────────────────────────────────────────
function NewItemModal({
  onClose,
  onCreate,
}: {
  onClose: () => void;
  onCreate: (body: {
    scheduled_date: string;
    channel: string;
    title: string;
    body?: string;
    status?: string;
  }) => void;
}) {
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [channel, setChannel] = useState("instagram");
  const [body, setBody] = useState("");

  return (
    <Modal title="New content item" icon={<CalendarPlus size={18} className="text-pulse" />} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!title.trim()) return;
          onCreate({ scheduled_date: date, channel, title: title.trim(), body: body || undefined, status: "draft" });
        }}
        className="space-y-3"
      >
        <div>
          <label htmlFor="ni-title" className="t-label mb-1.5 block">
            Title
          </label>
          <input
            id="ni-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="input w-full"
            placeholder="e.g. Ward 12 water supply reel"
            required
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="ni-date" className="t-label mb-1.5 block">
              Date
            </label>
            <input
              id="ni-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="input w-full"
              required
            />
          </div>
          <div>
            <label htmlFor="ni-channel" className="t-label mb-1.5 block">
              Channel
            </label>
            <select
              id="ni-channel"
              value={channel}
              onChange={(e) => setChannel(e.target.value)}
              className="input w-full"
            >
              {Object.entries(CHANNELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div>
          <label htmlFor="ni-body" className="t-label mb-1.5 block">
            Draft copy (optional)
          </label>
          <textarea
            id="ni-body"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            className="input h-24 w-full !rounded-xl"
          />
        </div>
        <p className="t-caption">
          New items start as drafts — move them through Awaiting approval → Scheduled → Published
          on the Board.
        </p>
        <div className="flex justify-end gap-2 border-t border-line pt-4">
          <button type="button" onClick={onClose} className="btn-ghost">
            Cancel
          </button>
          <button type="submit" disabled={!title.trim()} className="btn-dark disabled:opacity-40">
            Add item
          </button>
        </div>
      </form>
    </Modal>
  );
}
