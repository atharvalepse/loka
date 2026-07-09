import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  PolarAngleAxis,
  RadialBar,
  RadialBarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ErrorState,
  Section,
  SkeletonCard,
  SkeletonKpis,
  StatTile,
} from "../../components/ui";
import { getCommandCenter, getPublicVoice, getTrends } from "../../lib/api";
import { scoreColor, useChartTheme } from "../../lib/chartTheme";
import { useFilters } from "../../lib/FiltersContext";
import { usePolitician } from "../../lib/PoliticianContext";
import { useData } from "../../lib/useData";

function Dot({ color }: { color: string }) {
  return <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: color }} />;
}

/** Real-time command view: score gauge, mix, platforms, trend, topics. */
export function LivePanel() {
  const { selected } = usePolitician();
  const { windowHours } = useFilters();
  const ct = useChartTheme();
  const id = selected?.id;
  const dep = id == null ? null : `${id}:${windowHours}`;
  const { data, loading, error, reload } = useData(() => getCommandCenter(id!), dep);
  const { data: trends } = useData(() => getTrends(id!), id);
  const { data: voice } = useData(() => getPublicVoice(id!), dep);

  if (loading && !data)
    return (
      <div className="space-y-5">
        <SkeletonKpis count={6} />
        <div className="grid gap-5 lg:grid-cols-3">
          <SkeletonCard lines={5} />
          <SkeletonCard lines={5} />
          <SkeletonCard lines={5} />
        </div>
      </div>
    );
  if (error || !data) return <ErrorState message={error} onRetry={reload} />;

  const total = data.positive_count + data.negative_count + data.neutral_count || 1;
  const posPct = Math.round((data.positive_count / total) * 100);
  const negPct = Math.round((data.negative_count / total) * 100);
  const sc = scoreColor(data.sentiment_score, ct.dark);
  const gauge = [{ name: "score", value: data.sentiment_score, fill: sc }];
  const dist = [
    { name: "Positive", value: data.positive_count, fill: ct.pos },
    { name: "Negative", value: data.negative_count, fill: ct.neg },
    { name: "Neutral", value: data.neutral_count, fill: ct.neu },
  ];
  const trend = data.trend.map((t) => ({
    t: new Date(t.bucket_hour).toLocaleTimeString([], { hour: "2-digit" }),
    score: t.sentiment_score,
    neg: t.negative_count,
  }));
  const topics = (trends?.top_topics ?? [])
    .slice(0, 6)
    .map((x) => ({ topic: x.topic, count: x.count }));
  const platforms = Object.entries(voice?.by_platform ?? {});
  const platformTotal = platforms.reduce((a, [, n]) => a + n, 0) || 1;

  return (
    <div className="space-y-5">
      {data.active_spike && (
        <div role="status" className="card border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">
          <strong>Active negative spike</strong> — negative mentions this hour are well above
          baseline.
        </div>
      )}
      {data.calibrating && (
        <div className="card px-4 py-2 t-body-sm text-coffee">
          Calibrating — less than a day of history; scores sharpen as data accrues.
        </div>
      )}

      {/* KPI row */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
        <StatTile label="Sentiment" value={`${data.sentiment_score}`} sub="0–100" color={sc} />
        <StatTile
          label="Positive"
          value={`${posPct}%`}
          sub={`${data.positive_count} mentions`}
          color={ct.pos}
        />
        <StatTile
          label="Negative"
          value={`${negPct}%`}
          sub={`${data.negative_count} mentions`}
          color={ct.neg}
        />
        <StatTile label="Mentions" value={`${data.total_mentions}`} color={ct.accent} />
        <StatTile label="Topics" value={`${trends?.top_topics.length ?? 0}`} sub="tracked" />
        <StatTile
          label="Spike"
          value={data.active_spike ? "LIVE" : "calm"}
          color={data.active_spike ? ct.neg : ct.pos}
        />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Gauge */}
        <Section title="Overall sentiment">
          <div className="relative">
            <ResponsiveContainer width="100%" height={190}>
              <RadialBarChart
                innerRadius="72%"
                outerRadius="100%"
                data={gauge}
                startAngle={210}
                endAngle={-30}
              >
                <PolarAngleAxis type="number" domain={[0, 100]} angleAxisId={0} tick={false} />
                <RadialBar background={{ fill: ct.track }} dataKey="value" cornerRadius={10} />
              </RadialBarChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="t-data text-[2.6rem] leading-none" style={{ color: sc }}>
                {data.sentiment_score}
              </span>
              <span className="t-label mt-1">out of 100</span>
            </div>
          </div>
          <div className="mt-2 text-center t-caption">{data.total_mentions} mentions in view</div>
        </Section>

        {/* Distribution donut */}
        <Section title="Sentiment mix">
          <ResponsiveContainer width="100%" height={190}>
            <PieChart>
              <Pie
                data={dist}
                dataKey="value"
                nameKey="name"
                innerRadius={50}
                outerRadius={75}
                paddingAngle={3}
                stroke="none"
              >
                {dist.map((d) => (
                  <Cell key={d.name} fill={d.fill} />
                ))}
              </Pie>
              <Tooltip {...ct.tooltip} />
            </PieChart>
          </ResponsiveContainer>
          <div className="flex flex-wrap justify-center gap-4 t-caption">
            <span className="flex items-center gap-1.5">
              <Dot color={ct.pos} /> {data.positive_count}
            </span>
            <span className="flex items-center gap-1.5">
              <Dot color={ct.neg} /> {data.negative_count}
            </span>
            <span className="flex items-center gap-1.5">
              <Dot color={ct.neu} /> {data.neutral_count}
            </span>
          </div>
        </Section>

        {/* Platform split */}
        <Section title="Where people talk">
          {platforms.length ? (
            <div className="space-y-3">
              {platforms.map(([p, n]) => {
                const pct = Math.round((n / platformTotal) * 100);
                return (
                  <div key={p}>
                    <div className="flex justify-between t-caption">
                      <span className="uppercase">{p}</span>
                      <span>
                        {n} · {pct}%
                      </span>
                    </div>
                    <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-surface2">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${pct}%`, background: ct.accent }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="t-body-sm text-mocha">No mentions yet.</p>
          )}
        </Section>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Trend */}
        <Section title="Sentiment trend">
          <ResponsiveContainer width="100%" height={240}>
            <LineChart data={trend}>
              <defs>
                <linearGradient id="ccTrend" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor={ct.accent} stopOpacity={0.6} />
                  <stop offset="100%" stopColor={ct.accent} stopOpacity={1} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke={ct.grid} />
              <XAxis dataKey="t" tick={{ fontSize: 11, fill: ct.axis }} stroke={ct.grid} />
              <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: ct.axis }} stroke={ct.grid} />
              <Tooltip {...ct.tooltip} />
              <Line type="monotone" dataKey="score" stroke="url(#ccTrend)" strokeWidth={3} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </Section>

        {/* Top topics */}
        <Section title="Top topics driving conversation">
          {topics.length ? (
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={topics} layout="vertical" margin={{ left: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={ct.grid} horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11, fill: ct.axis }} stroke={ct.grid} />
                <YAxis
                  type="category"
                  dataKey="topic"
                  tick={{ fontSize: 11, fill: ct.axis }}
                  width={80}
                  stroke={ct.grid}
                />
                <Tooltip {...ct.tooltip} cursor={{ fill: ct.accentSoft }} />
                <Bar dataKey="count" fill={ct.accent} radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <p className="t-body-sm text-mocha">No topics tagged yet.</p>
          )}
        </Section>
      </div>
    </div>
  );
}
