import { ArrowUpDown, ListFilter, Send, User } from "lucide-react";
import { useMemo, useState } from "react";
import {
  Badge,
  EmptyState,
  ErrorState,
  Skeleton,
  SkeletonCard,
} from "../../components/ui";
import { PageHeader } from "../../layout/PageHeader";
import { getInbox, type InboxItem } from "../../lib/api";
import { useFilters } from "../../lib/FiltersContext";
import { fmtDate, fmtTime } from "../../lib/format";
import { INBOX_TAGS, platformMeta, TAG_TONE, tagLabel, tagTone } from "../../lib/labels";
import { NoAccount } from "../../components/ui";
import { usePolitician } from "../../lib/PoliticianContext";
import { useData } from "../../lib/useData";
import { ReplyModal } from "./ReplyModal";

export default function InboxPage() {
  const { selected } = usePolitician();
  const { windowHours } = useFilters();
  const dep = selected?.id == null ? null : `${selected.id}:${windowHours}`;
  const { data, loading, error, reload } = useData(() => getInbox(selected!.id, windowHours), dep);
  const [tag, setTag] = useState("all");
  const [source, setSource] = useState("all");
  const [sort, setSort] = useState("newest");
  const [active, setActive] = useState<InboxItem | null>(null);

  const items = useMemo(() => {
    let list = data?.items ? [...data.items] : [];
    if (tag !== "all") list = list.filter((i) => i.category === tag);
    if (source !== "all") list = list.filter((i) => platformMeta(i.platform).label === source);
    list.sort((a, b) => {
      if (sort === "tag") return a.category.localeCompare(b.category);
      const ta = a.platform_ts ? Date.parse(a.platform_ts) : 0;
      const tb = b.platform_ts ? Date.parse(b.platform_ts) : 0;
      return sort === "oldest" ? ta - tb : tb - ta;
    });
    return list;
  }, [data, tag, source, sort]);

  const sources = useMemo(
    () => Array.from(new Set((data?.items ?? []).map((i) => platformMeta(i.platform).label))),
    [data],
  );

  if (!selected)
    return (
      <>
        <PageHeader title="Inbox" subtitle="Citizen messages, auto-sorted." />
        <NoAccount />
      </>
    );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Inbox"
        subtitle="Citizen messages, auto-sorted — reply with AI in the right tone."
      />

      {/* Toolbar: filter + sort */}
      <div className="card flex flex-wrap items-center gap-3 p-3">
        <div className="flex items-center gap-2 text-sm text-coffee/70">
          <ListFilter size={16} aria-hidden /> Filter
        </div>
        <Select value={tag} onChange={setTag} label="Filter by tag">
          <option value="all">All tags</option>
          {INBOX_TAGS.map((t) => (
            <option key={t} value={t}>
              {tagLabel(t)}
            </option>
          ))}
        </Select>
        <Select value={source} onChange={setSource} label="Filter by source">
          <option value="all">All sources</option>
          {sources.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </Select>
        <div className="ml-auto flex items-center gap-2 text-sm text-coffee/70">
          <ArrowUpDown size={16} aria-hidden /> Sort
        </div>
        <Select value={sort} onChange={setSort} label="Sort order">
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="tag">By tag</option>
        </Select>
      </div>

      {/* Tag count chips */}
      {data && (
        <div className="flex flex-wrap gap-2">
          {INBOX_TAGS.map((t) => (
            <button
              key={t}
              onClick={() => setTag(tag === t ? "all" : t)}
              aria-pressed={tag === t}
              className={`chip capitalize transition ${
                tag === t ? tagTone(t).badge + " ring-1 ring-current" : "bg-surface2 text-coffee"
              }`}
            >
              {tagLabel(t)}: {data.counts[t] ?? 0}
            </button>
          ))}
        </div>
      )}

      {loading && !data && (
        <div className="space-y-3">
          <div className="card flex items-center gap-4 p-4">
            <Skeleton className="h-9 w-9 rounded-full" />
            <Skeleton className="h-4 flex-1" />
          </div>
          <SkeletonCard lines={6} />
        </div>
      )}
      {error && <ErrorState message={error} onRetry={reload} />}

      {/* Table */}
      {data && (
        <div className="card overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b border-line text-left t-label">
                  <th className="px-4 py-3 font-semibold">Message</th>
                  <th className="px-3 py-3 font-semibold">Tag</th>
                  <th className="px-3 py-3 font-semibold">Source</th>
                  <th className="px-3 py-3 font-semibold">Date</th>
                  <th className="px-3 py-3 font-semibold">Time</th>
                  <th className="px-4 py-3 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody>
                {items.map((it) => {
                  const s = platformMeta(it.platform);
                  const tone = tagTone(it.category);
                  return (
                    <tr
                      key={it.mention_id}
                      className="border-b border-line/60 last:border-0 hover:bg-surface2/40"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <span
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${tone.badge}`}
                          >
                            <User size={16} aria-hidden />
                          </span>
                          <span className="line-clamp-1 max-w-[320px] text-ink">{it.text}</span>
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <Badge tone={TAG_TONE[it.category] ?? "neutral"}>
                          {tagLabel(it.category)}
                        </Badge>
                      </td>
                      <td className="px-3 py-3">
                        <span className="flex items-center gap-1.5 text-coffee/80">
                          <span className={`h-2.5 w-2.5 rounded-full ${s.dot}`} />
                          {s.label}
                        </span>
                      </td>
                      <td className="tabular px-3 py-3 text-coffee/70">{fmtDate(it.platform_ts)}</td>
                      <td className="tabular px-3 py-3 text-coffee/70">{fmtTime(it.platform_ts)}</td>
                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={() => setActive(it)}
                          className="inline-flex items-center gap-1.5 rounded-full bg-inverse px-3 py-1.5 text-xs font-semibold text-onInverse transition hover:opacity-90"
                        >
                          <Send size={13} /> Reply
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {items.length === 0 && (
                  <tr>
                    <td colSpan={6} className="p-4">
                      <EmptyState
                        title="No messages match these filters"
                        hint="Try clearing the tag or source filter."
                        action={
                          <button
                            onClick={() => {
                              setTag("all");
                              setSource("all");
                            }}
                            className="btn-ghost"
                          >
                            Clear filters
                          </button>
                        }
                        className="border-0 shadow-none"
                      />
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {active && (
        <ReplyModal item={active} politicianId={selected.id} onClose={() => setActive(null)} />
      )}
    </div>
  );
}

function Select({
  value,
  onChange,
  label,
  children,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="flex items-center gap-1.5 text-sm">
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="rounded-full border border-line bg-surface2/60 px-3 py-1.5 text-sm capitalize text-ink outline-none"
      >
        {children}
      </select>
    </label>
  );
}
