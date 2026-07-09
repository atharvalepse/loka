import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ErrorState, Section, SkeletonChart, StatTile } from "../../components/ui";
import { getTrends } from "../../lib/api";
import { useChartTheme } from "../../lib/chartTheme";
import { fmtDateTime } from "../../lib/format";
import { usePolitician } from "../../lib/PoliticianContext";
import { useData } from "../../lib/useData";

/** Topic leaderboard + mention volume over time. */
export function TopicsPanel() {
  const { selected } = usePolitician();
  const ct = useChartTheme();
  const { data, loading, error, reload } = useData(() => getTrends(selected!.id), selected?.id);

  if (loading && !data)
    return (
      <div className="space-y-5">
        <SkeletonChart height={280} />
        <SkeletonChart height={260} />
      </div>
    );
  if (error || !data) return <ErrorState message={error} onRetry={reload} />;

  const topics = data.top_topics.map((t) => ({ topic: t.topic, count: t.count }));
  const series = data.series.map((s) => ({
    t: fmtDateTime(s.bucket_hour),
    negative: s.negative,
    total: s.total,
  }));

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {topics.slice(0, 6).map((t) => (
          <StatTile key={t.topic} label={`#${t.topic}`} value={String(t.count)} color={ct.accent} />
        ))}
      </div>

      <Section title="Top topics">
        {topics.length ? (
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={topics} layout="vertical" margin={{ left: 24 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={ct.grid} horizontal={false} />
              <XAxis type="number" tick={{ fontSize: 12, fill: ct.axis }} stroke={ct.grid} />
              <YAxis
                type="category"
                dataKey="topic"
                tick={{ fontSize: 12, fill: ct.axis }}
                width={90}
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

      <Section title="Mention volume — negative vs total">
        <ResponsiveContainer width="100%" height={260}>
          <LineChart data={series}>
            <CartesianGrid strokeDasharray="3 3" stroke={ct.grid} />
            <XAxis dataKey="t" tick={{ fontSize: 11, fill: ct.axis }} stroke={ct.grid} />
            <YAxis tick={{ fontSize: 12, fill: ct.axis }} stroke={ct.grid} />
            <Tooltip {...ct.tooltip} />
            <Line type="monotone" dataKey="total" stroke={ct.accent} strokeWidth={3} dot={false} />
            <Line type="monotone" dataKey="negative" stroke={ct.neg} strokeWidth={2} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </Section>
    </div>
  );
}
