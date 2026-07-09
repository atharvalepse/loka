import { Badge, ErrorState, Section, SkeletonCard, StatTile } from "../../components/ui";
import { getPublicVoice } from "../../lib/api";
import { useChartTheme } from "../../lib/chartTheme";
import { useFilters } from "../../lib/FiltersContext";
import { platformMeta, SENTIMENT_TONE, sentimentTone } from "../../lib/labels";
import { usePolitician } from "../../lib/PoliticianContext";
import { useData } from "../../lib/useData";

const SENTIMENT_BORDER: Record<string, string> = {
  positive: "border-l-leaf",
  negative: "border-l-coral",
  neutral: "border-l-mocha",
};

/** Raw voices: sentiment/platform counts + recent mention stream. */
export function VoicesPanel() {
  const { selected } = usePolitician();
  const { windowHours } = useFilters();
  const ct = useChartTheme();
  const dep = selected?.id == null ? null : `${selected.id}:${windowHours}`;
  const { data, loading, error, reload } = useData(() => getPublicVoice(selected!.id), dep);

  if (loading && !data)
    return (
      <div className="space-y-5">
        <SkeletonCard lines={2} />
        <SkeletonCard lines={6} />
      </div>
    );
  if (error || !data) return <ErrorState message={error} onRetry={reload} />;

  const totalSent = Object.values(data.by_sentiment).reduce((a, b) => a + b, 0) || 1;
  const sentColor: Record<string, string> = { positive: ct.pos, negative: ct.neg, neutral: ct.neu };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-3 gap-4 lg:grid-cols-6">
        {Object.entries(data.by_sentiment).map(([k, v]) => (
          <StatTile
            key={k}
            label={k}
            value={String(v)}
            sub={`${Math.round((v / totalSent) * 100)}%`}
            color={sentColor[k]}
          />
        ))}
        {Object.entries(data.by_platform).map(([k, v]) => (
          <StatTile key={k} label={platformMeta(k).label} value={String(v)} color={ct.accent} />
        ))}
      </div>

      <Section title="Recent mentions">
        <div className="space-y-3">
          {data.samples.map((s, i) => {
            const label = s.sentiment_label ?? "neutral";
            return (
              <div
                key={i}
                className={`panel border-l-4 p-3.5 ${SENTIMENT_BORDER[label] ?? "border-l-mocha"}`}
              >
                <p className="text-sm text-ink">{s.text}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2 t-caption">
                  <span className="rounded-md bg-surface2 px-1.5 py-0.5 uppercase">
                    {platformMeta(s.platform).label}
                  </span>
                  <span className={`capitalize ${sentimentTone(label).text}`}>
                    {SENTIMENT_TONE[label] ? label : "neutral"}
                  </span>
                  <span>· {s.likes} likes</span>
                  {s.topics.map((t) => (
                    <Badge key={t} tone="accent" className="!text-[0.7rem]">
                      #{t}
                    </Badge>
                  ))}
                </div>
              </div>
            );
          })}
          {!data.samples.length && <p className="t-body-sm text-mocha">No mentions yet.</p>}
        </div>
      </Section>
    </div>
  );
}
