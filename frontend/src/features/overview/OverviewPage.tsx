import {
  Activity,
  Download,
  MessageSquare,
  Printer,
  ShieldAlert,
  TrendingUp,
} from "lucide-react";
import { Link } from "react-router-dom";
import { ScoreRing } from "../../components/viz/ScoreRing";
import { SentimentBlobs } from "../../components/viz/SentimentBlobs";
import { Kpi, Section, SkeletonCard, SkeletonKpis } from "../../components/ui";
import { NoAccount } from "../../components/ui";
import { PageHeader } from "../../layout/PageHeader";
import {
  exportCsvUrl,
  getAIBrief,
  getAlerts,
  getCommandCenter,
  getElectionIntel,
  getThreatScore,
} from "../../lib/api";
import { useChartTheme } from "../../lib/chartTheme";
import { useFilters } from "../../lib/FiltersContext";
import { fmtDateTime, todayLabel } from "../../lib/format";
import { severityTone } from "../../lib/labels";
import { usePolitician } from "../../lib/PoliticianContext";
import { useToast } from "../../lib/toast";
import { useData } from "../../lib/useData";
import { GettingStarted } from "./GettingStarted";

export default function OverviewPage() {
  const { selected } = usePolitician();
  const { range, windowHours } = useFilters();
  const ct = useChartTheme();
  const toast = useToast();
  const dep = selected?.id == null ? null : `${selected.id}:${windowHours}`;
  const cc = useData(() => getCommandCenter(selected!.id), dep);
  const brief = useData(() => getAIBrief(selected!.id), selected?.id);
  const threat = useData(() => getThreatScore(selected!.id), selected?.id);
  const election = useData(() => getElectionIntel(selected!.id), selected?.id);
  const alerts = useData(() => getAlerts(selected!.id), selected?.id);

  if (!selected)
    return (
      <>
        <PageHeader title="Welcome to LOKA" subtitle="Connect an account to begin." />
        <NoAccount />
      </>
    );

  const score = cc.data?.sentiment_score ?? 0;
  const total = cc.data?.total_mentions ?? 0;
  const win = election.data?.win_probability;
  const sev = threat.data?.severity ?? "—";

  // Period-over-period sentiment delta from the trend series.
  const trend = cc.data?.trend ?? [];
  const sentimentDelta =
    trend.length >= 2
      ? Math.round(trend[trend.length - 1].sentiment_score - trend[0].sentiment_score)
      : null;

  const exportReport = () => {
    window.open(exportCsvUrl(selected.id), "_blank");
    toast.push("Exporting mentions as CSV…", "success");
  };

  return (
    <>
      <PageHeader
        eyebrow={todayLabel()}
        title={`Hi, ${selected.name.split(" ")[0]}`}
        subtitle="Here's your political pulse today — sentiment, momentum, and what needs your attention."
        display
        actions={
          <>
            <button onClick={() => window.print()} className="btn-ghost">
              <Printer size={15} /> Print
            </button>
            <button onClick={exportReport} className="btn-dark">
              <Download size={15} /> Export
            </button>
          </>
        }
      />

      <GettingStarted politicianId={selected.id} />

      {/* KPI row */}
      {cc.loading && !cc.data ? (
        <SkeletonKpis />
      ) : (
        <div className="stagger grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Kpi
            label="Public sentiment"
            value={cc.data ? score : null}
            hint={`vs start of ${range.short}`}
            icon={Activity}
            tone="accent"
            delta={sentimentDelta}
          />
          <Kpi
            label={`Mentions · ${range.short}`}
            value={cc.data ? total : null}
            hint="across all sources"
            icon={MessageSquare}
            tone="neutral"
          />
          <Kpi
            label="Win probability"
            value={win ?? null}
            suffix="%"
            hint={
              election.data
                ? `${election.data.confidence_low}–${election.data.confidence_high}% range`
                : undefined
            }
            icon={TrendingUp}
            tone="positive"
          />
          <Kpi
            label="Threat level"
            value={threat.data ? threat.data.score : null}
            hint={sev}
            icon={ShieldAlert}
            tone="negative"
            valueClass={threat.data ? severityTone(sev).text : "text-ink"}
          />
        </div>
      )}

      {/* Hero + priorities */}
      <div className="mt-5 grid gap-4 lg:grid-cols-3">
        {cc.loading && !cc.data ? (
          <SkeletonCard lines={6} className="lg:col-span-2" />
        ) : (
          <Section
            title="Today's public mood"
            className="lg:col-span-2"
            action={
              cc.data?.active_spike ? (
                <span className="chip bg-coral/15 text-coral">Active spike</span>
              ) : undefined
            }
          >
            <div className="flex flex-col items-center gap-3 sm:flex-row sm:gap-5">
              <ScoreRing value={score} color={ct.accent} track={ct.track} />
              <div className="h-[230px] min-w-0 flex-1">
                <SentimentBlobs
                  blobs={[
                    { label: "Positive", value: cc.data?.positive_count ?? 0, color: ct.pos },
                    { label: "Negative", value: cc.data?.negative_count ?? 0, color: ct.neg },
                    { label: "Neutral", value: cc.data?.neutral_count ?? 0, color: ct.neu },
                  ]}
                />
              </div>
            </div>
            <div className="mt-3 flex items-center gap-4 border-t border-line pt-4">
              <Legend color={ct.pos} label="Positive" />
              <Legend color={ct.neu} label="Neutral" />
              <Legend color={ct.neg} label="Negative" />
              <Link
                to="/sentiment"
                className="t-label ml-auto text-pulse transition hover:text-ink"
              >
                View full sentiment →
              </Link>
            </div>
          </Section>
        )}

        <div className="card-dark p-6">
          <h2 className="t-h3 text-white">Priorities this week</h2>
          <p className="t-label mb-5 mt-1 text-white/45">AI-recommended actions</p>
          {brief.data?.actions?.length ? (
            <ol className="space-y-3.5">
              {brief.data.actions.slice(0, 4).map((a, i) => (
                <li key={i} className="flex gap-3">
                  <span className="t-data flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-pulse text-xs text-white">
                    {i + 1}
                  </span>
                  <span className="t-body-sm text-white/90">{a}</span>
                </li>
              ))}
            </ol>
          ) : brief.error ? (
            <p className="t-body-sm text-coral">
              Couldn't load recommendations.{" "}
              <button onClick={brief.reload} className="font-semibold underline">
                Retry
              </button>
            </p>
          ) : (
            <p className="t-body-sm text-white/55">Your brief is generating…</p>
          )}
        </div>
      </div>

      {/* Brief + alerts */}
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Section title="Daily brief" className="lg:col-span-2">
          <p className="t-body text-coffee">
            {brief.data?.summary ?? "Your daily brief is being prepared."}
          </p>
        </Section>

        <Section
          title="Recent alerts"
          action={
            <Link to="/alerts" className="t-label text-pulse transition hover:text-ink">
              View all
            </Link>
          }
        >
          {alerts.error ? (
            <p className="t-body-sm text-coral">
              Couldn't load alerts.{" "}
              <button onClick={alerts.reload} className="font-semibold underline">
                Retry
              </button>
            </p>
          ) : alerts.data?.alerts?.length ? (
            <ul className="space-y-3.5">
              {alerts.data.alerts.slice(0, 4).map((a) => (
                <li key={a.id} className="flex gap-3">
                  <span
                    className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${severityTone(a.severity).dot}`}
                  />
                  <div className="min-w-0">
                    <div className="t-body-sm font-semibold text-ink">{a.title}</div>
                    <div className="t-caption mt-0.5">{fmtDateTime(a.created_at)}</div>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="t-body-sm text-coffee/70">No alerts right now. All calm.</p>
          )}
        </Section>
      </div>
    </>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="t-caption flex items-center gap-1.5 text-coffee">
      <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: color }} />
      {label}
    </span>
  );
}
