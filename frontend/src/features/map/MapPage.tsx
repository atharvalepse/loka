import { Download } from "lucide-react";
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
import {
  EmptyState,
  ErrorState,
  NoAccount,
  Section,
  SkeletonCard,
  SkeletonChart,
} from "../../components/ui";
import { IndiaMap } from "../../components/viz/IndiaMap";
import { PageHeader } from "../../layout/PageHeader";
import { exportCsvUrl, getGeo, getGrowth, getIdentity } from "../../lib/api";
import { useChartTheme } from "../../lib/chartTheme";
import { fmtNum } from "../../lib/format";
import { usePolitician } from "../../lib/PoliticianContext";
import { useData } from "../../lib/useData";

export default function MapPage() {
  const { selected } = usePolitician();
  const ct = useChartTheme();
  const id = selected?.id;
  const { data, loading, error, reload } = useData(() => getIdentity(id!), id);
  const { data: geo } = useData(() => getGeo(id!), id);
  const { data: growth } = useData(() => getGrowth(id!), id);

  const header = (
    <PageHeader
      title="Map"
      subtitle="Where your support is — geography, audience and reach."
      actions={
        selected ? (
          <a href={exportCsvUrl(selected.id)} className="btn-ghost">
            <Download size={14} /> Export CSV
          </a>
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
      <>
        {header}
        <div className="grid gap-5 lg:grid-cols-2">
          <SkeletonCard lines={8} />
          <div className="space-y-5">
            <SkeletonChart height={180} />
            <SkeletonChart height={170} />
          </div>
        </div>
      </>
    );
  if (error || !data)
    return (
      <>
        {header}
        <ErrorState message={error} onRetry={reload} />
      </>
    );

  const growthSeries = (growth?.series ?? []).map((s) => ({
    day: s.day.slice(5),
    reach: s.reach,
    engagement: s.engagement,
  }));

  return (
    <div className="space-y-5">
      {header}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Section title="Where the conversation is">
          <IndiaMap cities={geo?.cities ?? []} />
        </Section>
        <div className="space-y-5">
          <Section title="Reach & engagement (14d)">
            <ResponsiveContainer width="100%" height={180}>
              <LineChart data={growthSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke={ct.grid} />
                <XAxis dataKey="day" tick={{ fontSize: 11, fill: ct.axis }} stroke={ct.grid} />
                <YAxis tick={{ fontSize: 11, fill: ct.axis }} stroke={ct.grid} />
                <Tooltip {...ct.tooltip} />
                <Line type="monotone" dataKey="reach" stroke={ct.accent} strokeWidth={3} dot={false} />
                <Line type="monotone" dataKey="engagement" stroke={ct.pos} strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </Section>
          <Section title="Audience by city (follower %)">
            <ResponsiveContainer width="100%" height={170}>
              <BarChart data={data.audience.map((c) => ({ city: c.city, pct: c.follower_pct }))}>
                <CartesianGrid strokeDasharray="3 3" stroke={ct.grid} />
                <XAxis dataKey="city" tick={{ fontSize: 10, fill: ct.axis }} stroke={ct.grid} />
                <YAxis tick={{ fontSize: 11, fill: ct.axis }} stroke={ct.grid} />
                <Tooltip {...ct.tooltip} cursor={{ fill: ct.accentSoft }} />
                <Bar dataKey="pct" fill={ct.accent} radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </Section>
        </div>
      </div>

      <Section title="Top posts by engagement">
        {data.top_posts.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead>
                <tr className="border-b border-line text-left t-label">
                  <th className="py-2.5 font-semibold">Post</th>
                  <th className="py-2.5 font-semibold">Platform</th>
                  <th className="py-2.5 text-right font-semibold">Likes</th>
                  <th className="py-2.5 text-right font-semibold">Comments</th>
                  <th className="py-2.5 text-right font-semibold">Reach</th>
                  <th className="py-2.5 text-right font-semibold">Engagement</th>
                </tr>
              </thead>
              <tbody className="text-coffee">
                {data.top_posts.map((p) => (
                  <tr key={p.post_id} className="border-b border-line/60 last:border-0">
                    <td className="py-2.5 font-mono text-xs text-mocha">
                      {p.post_id.slice(0, 16)}…
                    </td>
                    <td className="uppercase">{p.platform}</td>
                    <td className="tabular text-right">{fmtNum(p.likes)}</td>
                    <td className="tabular text-right">{fmtNum(p.comments_count)}</td>
                    <td className="tabular text-right">{fmtNum(p.reach)}</td>
                    <td className="tabular text-right font-bold text-pulse">
                      {fmtNum(p.engagement)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            title="No posts ingested yet"
            hint="Posts appear after the first ingestion cycle."
            className="border-0 shadow-none"
          />
        )}
      </Section>
    </div>
  );
}
