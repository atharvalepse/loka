import { Eye, Flame, Heart, MessageSquare } from "lucide-react";
import {
  ErrorState,
  Kpi,
  MeterBar,
  NoAccount,
  Section,
  SkeletonCard,
  SkeletonKpis,
} from "../../components/ui";
import { PageHeader } from "../../layout/PageHeader";
import { getExecutiveAnalytics } from "../../lib/api";
import { useChartTheme } from "../../lib/chartTheme";
import { useFilters } from "../../lib/FiltersContext";
import { fmtNum } from "../../lib/format";
import { platformMeta } from "../../lib/labels";
import { usePolitician } from "../../lib/PoliticianContext";
import { useData } from "../../lib/useData";

const HOURS = Array.from({ length: 24 }, (_, h) => h);

export default function AnalyticsPage() {
  const { selected } = usePolitician();
  const { range, windowHours } = useFilters();
  const ct = useChartTheme();
  const dep = selected?.id == null ? null : `${selected.id}:${windowHours}`;
  const { data, loading, error, reload } = useData(
    () => getExecutiveAnalytics(selected!.id, windowHours),
    dep,
  );

  const header = (
    <PageHeader
      title="Analytics"
      subtitle="Executive view — reach, engagement, best posting times and AI recommendations."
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
        <SkeletonKpis />
        <SkeletonCard lines={8} />
      </div>
    );
  if (error || !data)
    return (
      <>
        {header}
        <ErrorState message={error} onRetry={reload} />
      </>
    );

  const s = data.summary;
  const platforms = Object.entries(s.engagement_by_platform);
  const platformTotal = platforms.reduce((a, [, n]) => a + n, 0) || 1;

  return (
    <div className="space-y-5">
      {header}

      {/* KPI row */}
      <div className="stagger grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi label={`Reach · ${range.short}`} value={s.reach} icon={Eye} tone="accent" />
        <Kpi label="Engagement" value={s.engagement} icon={Heart} tone="positive" />
        <Kpi
          label="Engagement rate"
          value={s.engagement_rate_pct}
          suffix="%"
          hint="engagement / reach"
          icon={Flame}
          tone="warn"
        />
        <Kpi
          label="Mentions"
          value={s.mentions}
          hint={`avg sentiment ${s.avg_sentiment}/100`}
          icon={MessageSquare}
          tone="neutral"
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        {/* Best-time heatmap */}
        <Section
          title="Best time to post"
          className="lg:col-span-2"
          action={
            data.best_times.top_slots[0] ? (
              <span className="t-body-sm text-mocha">
                Peak: {data.best_times.top_slots[0].day} {fmtHour(data.best_times.top_slots[0].hour)}
              </span>
            ) : undefined
          }
        >
          {data.best_times.peak === 0 ? (
            <p className="t-body-sm text-mocha">
              Not enough post history yet — the heatmap fills as posts are ingested.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <div className="min-w-[560px]">
                <div className="mb-1 ml-10 flex">
                  {HOURS.filter((h) => h % 3 === 0).map((h) => (
                    <span key={h} className="w-[12.5%] t-caption">
                      {fmtHour(h)}
                    </span>
                  ))}
                </div>
                {data.best_times.grid.map((row, d) => (
                  <div key={d} className="mb-1 flex items-center gap-1">
                    <span className="w-9 shrink-0 t-caption">{data.best_times.weekdays[d]}</span>
                    {row.map((v, h) => {
                      const intensity = data.best_times.peak ? v / data.best_times.peak : 0;
                      return (
                        <span
                          key={h}
                          title={`${data.best_times.weekdays[d]} ${fmtHour(h)} — avg engagement ${fmtNum(v)}`}
                          className="h-4 flex-1 rounded-[3px]"
                          style={{
                            background:
                              intensity === 0
                                ? ct.track
                                : `rgba(255,106,38,${0.15 + intensity * 0.85})`,
                          }}
                        />
                      );
                    })}
                  </div>
                ))}
                <div className="mt-2 flex items-center gap-2 t-caption">
                  <span>less</span>
                  {[0.15, 0.4, 0.65, 1].map((o) => (
                    <span
                      key={o}
                      className="h-3 w-3 rounded-[3px]"
                      style={{ background: `rgba(255,106,38,${o})` }}
                    />
                  ))}
                  <span>more</span>
                </div>
              </div>
            </div>
          )}
          {data.best_times.top_slots.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {data.best_times.top_slots.map((slot, i) => (
                <span key={i} className="chip bg-pulse/15 text-pulse">
                  #{i + 1} {slot.day} {fmtHour(slot.hour)}
                </span>
              ))}
            </div>
          )}
        </Section>

        {/* Engagement by platform */}
        <Section title="Engagement by platform">
          {platforms.length ? (
            <div className="space-y-4">
              {platforms
                .sort(([, a], [, b]) => b - a)
                .map(([p, n]) => (
                  <MeterBar
                    key={p}
                    label={platformMeta(p).label}
                    value={(100 * n) / platformTotal}
                    display={fmtNum(n)}
                  />
                ))}
              <p className="t-caption border-t border-line pt-3">
                {fmtNum(s.impressions)} impressions in window
              </p>
            </div>
          ) : (
            <p className="t-body-sm text-mocha">No platform engagement yet.</p>
          )}
        </Section>
      </div>

      {/* AI recommendations */}
      <Section dark title="AI recommendations">
        {data.recommendations.length ? (
          <ol className="grid gap-3 sm:grid-cols-2">
            {data.recommendations.map((r, i) => (
              <li key={i} className="flex gap-3">
                <span className="t-data flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-pulse text-xs text-white">
                  {i + 1}
                </span>
                <span className="t-body-sm text-white/90">{r}</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="t-body-sm text-white/55">Recommendations are being prepared.</p>
        )}
      </Section>
    </div>
  );
}

function fmtHour(h: number): string {
  const period = h < 12 ? "AM" : "PM";
  const display = h % 12 === 0 ? 12 : h % 12;
  return `${display}${period}`;
}
