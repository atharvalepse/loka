import { ErrorState, NoAccount, Section, SkeletonCard } from "../../components/ui";
import { PageHeader } from "../../layout/PageHeader";
import {
  getElectionIntel,
  getMediaIntel,
  getOpposition,
  type Contender,
} from "../../lib/api";
import { useChartTheme } from "../../lib/chartTheme";
import { useFilters } from "../../lib/FiltersContext";
import { usePolitician } from "../../lib/PoliticianContext";
import { useData } from "../../lib/useData";

export default function CompetitionPage() {
  const { selected } = usePolitician();
  const { windowHours } = useFilters();
  const ct = useChartTheme();
  const dep = selected?.id == null ? null : `${selected.id}:${windowHours}`;
  const election = useData(() => getElectionIntel(selected!.id), selected?.id);
  const media = useData(() => getMediaIntel(selected!.id, windowHours), dep);
  const opp = useData(() => getOpposition(selected!.id, windowHours), dep);

  if (!selected)
    return (
      <>
        <PageHeader title="Competition" subtitle="Rivals, media and election readiness." />
        <NoAccount />
      </>
    );

  const supportColor: Record<string, string> = {
    core: ct.pos,
    swing: ct.accent,
    undecided: ct.neu,
    opposition: ct.neg,
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Competition"
        subtitle="Rivals, media share-of-voice, and your election readiness."
      />

      {/* Election readiness */}
      {election.loading && !election.data ? (
        <SkeletonCard lines={6} />
      ) : election.error ? (
        <ErrorState message={election.error} onRetry={election.reload} />
      ) : election.data ? (
        <Section title="Election readiness">
          <div className="grid grid-cols-3 gap-3">
            <Metric label="Support" value={election.data.support_score} suffix="/100" />
            <Metric label="Momentum" value={election.data.momentum_score} suffix="/100" />
            <Metric
              label="Win probability"
              value={election.data.win_probability}
              suffix="%"
              sub={`${election.data.confidence_low}–${election.data.confidence_high}% CI`}
              accent
            />
          </div>
          <div className="mt-5">
            <div className="t-label mb-1.5">Support base</div>
            <div className="flex h-5 overflow-hidden rounded-full bg-surface2">
              {Object.entries(supportColor).map(([k, c]) => (
                <div
                  key={k}
                  style={{
                    width: `${election.data!.support_breakdown[k] ?? 0}%`,
                    background: c,
                  }}
                  title={`${k}: ${election.data!.support_breakdown[k] ?? 0}%`}
                />
              ))}
            </div>
            <div className="mt-1.5 flex flex-wrap gap-x-4 t-caption">
              {Object.entries(election.data.support_breakdown).map(([k, v]) => (
                <span key={k} className="flex items-center gap-1.5 capitalize">
                  <span
                    className="inline-block h-2 w-2 rounded-full"
                    style={{ background: supportColor[k] ?? ct.neu }}
                  />
                  {k}: {v}%
                </span>
              ))}
            </div>
          </div>
          <div className="mt-5">
            <div className="t-label mb-2">Voter segments</div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {election.data.voter_segments.map((s) => (
                <div key={s.segment} className="panel p-3 text-sm">
                  <div className="capitalize text-ink">{s.segment.replace(/_/g, " ")}</div>
                  <div className="t-caption mt-0.5">
                    {s.mentions} mentions · {s.negative_pct}% neg
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Section>
      ) : null}

      {/* Opposition */}
      {opp.loading && !opp.data ? (
        <SkeletonCard lines={4} />
      ) : opp.error ? (
        <ErrorState message={opp.error} onRetry={opp.reload} />
      ) : opp.data ? (
        <Section title="Opposition — share of voice">
          <div className="space-y-3">
            {opp.data.contenders.map((c) => (
              <ContenderRow key={c.name} c={c} selfColor={ct.accent} otherColor={ct.neu} />
            ))}
          </div>
        </Section>
      ) : null}

      {/* Media intelligence */}
      {media.loading && !media.data ? (
        <SkeletonCard lines={4} />
      ) : media.error ? (
        <ErrorState message={media.error} onRetry={media.reload} />
      ) : media.data ? (
        <Section title="Media — by source">
          {media.data.total === 0 ? (
            <p className="t-body-sm text-mocha">No source activity in this window yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-sm">
                <thead>
                  <tr className="border-b border-line text-left t-label">
                    <th className="py-2.5 font-semibold">Source</th>
                    <th className="py-2.5 font-semibold">Share</th>
                    <th className="py-2.5 font-semibold">Mentions</th>
                    <th className="py-2.5 font-semibold">Avg sentiment</th>
                    <th className="py-2.5 font-semibold">Neg %</th>
                  </tr>
                </thead>
                <tbody>
                  {media.data.sources.map((s) => (
                    <tr key={s.source} className="border-b border-line/60 text-ink last:border-0">
                      <td className="py-2 font-medium capitalize">{s.source}</td>
                      <td className="tabular">{s.share_pct}%</td>
                      <td className="tabular">{s.mentions}</td>
                      <td
                        className="tabular"
                        style={{ color: s.avg_sentiment < 0 ? ct.neg : ct.pos }}
                      >
                        {s.avg_sentiment.toFixed(2)}
                      </td>
                      <td className="tabular">{s.negative_pct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>
      ) : null}
    </div>
  );
}

function Metric({
  label,
  value,
  suffix,
  sub,
  accent,
}: {
  label: string;
  value: number;
  suffix: string;
  sub?: string;
  accent?: boolean;
}) {
  return (
    <div className={`panel p-4 text-center ${accent ? "ring-1 ring-pulse/40" : ""}`}>
      <div className="t-label">{label}</div>
      <div className={`t-data text-[1.7rem] ${accent ? "text-pulse" : "text-ink"}`}>
        {value}
        <span className="text-base font-normal text-mocha">{suffix}</span>
      </div>
      {sub && <div className="t-caption">{sub}</div>}
    </div>
  );
}

function ContenderRow({
  c,
  selfColor,
  otherColor,
}: {
  c: Contender;
  selfColor: string;
  otherColor: string;
}) {
  return (
    <div className="flex items-center gap-3">
      <div className={`w-40 shrink-0 text-sm ${c.is_self ? "font-bold text-pulse" : "text-ink"}`}>
        {c.name}
        {c.is_self && " (you)"}
      </div>
      <div
        className="h-4 flex-1 overflow-hidden rounded-full bg-surface2"
        role="progressbar"
        aria-valuenow={c.share_of_voice}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`${c.name} share of voice`}
      >
        <div
          className="h-full rounded-full transition-[width] duration-500"
          style={{
            width: `${c.share_of_voice}%`,
            background: c.is_self ? selfColor : otherColor,
          }}
        />
      </div>
      <div className="tabular w-28 shrink-0 text-right t-caption">
        {c.share_of_voice}% · {c.avg_sentiment >= 0 ? "+" : ""}
        {c.avg_sentiment.toFixed(2)}
      </div>
    </div>
  );
}
