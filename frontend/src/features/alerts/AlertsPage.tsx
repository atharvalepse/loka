import { BellOff, MessageCircle, ShieldAlert } from "lucide-react";
import {
  Badge,
  EmptyState,
  ErrorState,
  MeterBar,
  NoAccount,
  Section,
  SkeletonCard,
  SkeletonKpis,
} from "../../components/ui";
import { PageHeader } from "../../layout/PageHeader";
import { getAlerts, getCrisis, getMisinfo, getThreatScore } from "../../lib/api";
import { fmtDateTime } from "../../lib/format";
import { SEVERITY_TONE, severityTone } from "../../lib/labels";
import { usePolitician } from "../../lib/PoliticianContext";
import { useData } from "../../lib/useData";

export default function AlertsPage() {
  const { selected } = usePolitician();
  const { data, loading, error, reload } = useData(() => getCrisis(selected!.id), selected?.id);
  const { data: misinfo } = useData(() => getMisinfo(selected!.id), selected?.id);
  const { data: threat } = useData(() => getThreatScore(selected!.id), selected?.id);
  const { data: feed } = useData(() => getAlerts(selected!.id), selected?.id);

  const header = (
    <PageHeader
      title="Alerts"
      subtitle="Threat score, spike alerts, misinformation watch and DM activity."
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
        <SkeletonKpis count={2} />
        <SkeletonCard lines={5} />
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

      {/* Threat score */}
      {threat && (
        <Section title={`Crisis threat score · last ${threat.window_hours}h`}>
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <div
              className={`flex h-28 w-28 shrink-0 flex-col items-center justify-center rounded-full ${severityTone(threat.severity).badge}`}
            >
              <span className="t-data text-4xl">{threat.score}</span>
              <span className="t-label mt-0.5 !text-current capitalize">{threat.severity}</span>
            </div>
            <div className="min-w-0 flex-1 space-y-2.5">
              <div className="t-caption">
                {threat.negative_mentions} negative mentions in window
              </div>
              {Object.entries(threat.components).map(([k, v]) => {
                const label = k.replace(/_/g, " ");
                return (
                  <MeterBar
                    key={k}
                    label={label[0].toUpperCase() + label.slice(1)}
                    value={v}
                    display={`${v}`}
                  />
                );
              })}
            </div>
          </div>
        </Section>
      )}

      {/* Spike status banner */}
      <div
        role="status"
        className={`card px-4 py-3 text-sm ${
          data.active_spike
            ? "border-coral/30 bg-coral/10 text-coral"
            : "border-leaf/25 bg-leaf/10 text-leaf"
        }`}
      >
        {data.active_spike
          ? "Active spike in the last 2 hours — a push notification has been sent (once)."
          : "No active spike. Sentiment is within normal range."}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Section title="Recent spike events">
          {data.recent_spikes.length ? (
            <ul className="space-y-2 text-sm">
              {data.recent_spikes.map((s) => (
                <li
                  key={s.bucket_hour}
                  className="panel flex items-center justify-between px-3 py-2"
                >
                  <span className="text-coffee/80">{fmtDateTime(s.bucket_hour)}</span>
                  <span className="font-bold text-coral">{s.negative_count} negative</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="t-body-sm text-mocha">No spikes recorded.</p>
          )}
        </Section>

        <Section title="ManyChat DM activity">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-pulse/15 text-pulse">
              <MessageCircle size={20} />
            </span>
            <div className="t-data text-4xl text-pulse">{data.dm_count.toLocaleString()}</div>
          </div>
          <p className="t-caption mt-2">
            DM metadata only (Meta blocks DM content), received via the ManyChat webhook.
          </p>
        </Section>
      </div>

      {/* Alerts feed */}
      <Section title="Alerts feed">
        {feed && feed.alerts.length > 0 ? (
          <ul className="space-y-2 text-sm">
            {feed.alerts.map((a) => (
              <li key={a.id} className="panel px-3.5 py-2.5">
                <div className="flex items-center justify-between gap-3">
                  <span className="flex min-w-0 items-center gap-2">
                    <Badge tone={SEVERITY_TONE[a.severity] ?? "neutral"}>{a.severity}</Badge>
                    <span className="truncate font-semibold text-ink">{a.title}</span>
                  </span>
                  <span className="t-caption shrink-0">{fmtDateTime(a.created_at)}</span>
                </div>
                {a.body && <p className="t-caption mt-1">{a.body}</p>}
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            icon={BellOff}
            title="No alerts"
            hint="Spike, misinformation and threat alerts land here."
            className="border-0 shadow-none"
          />
        )}
      </Section>

      {/* Misinformation watch */}
      {misinfo && (
        <Section
          title={`Misinformation watch · last ${misinfo.window_hours}h`}
          className={misinfo.flagged ? "border-coral/30" : ""}
          action={
            misinfo.flagged ? (
              <Badge tone="negative">
                <ShieldAlert size={12} className="mr-1 inline" />
                elevated
              </Badge>
            ) : undefined
          }
        >
          {misinfo.flagged ? (
            <div className="font-bold text-coral">
              Elevated claim/rumor volume: {misinfo.claim_volume} mentions
            </div>
          ) : (
            <div className="text-coffee/80">
              No unusual claim volume ({misinfo.claim_volume} flagged).
            </div>
          )}
          {misinfo.sample_texts.length > 0 && (
            <ul className="mt-3 space-y-1.5 t-caption">
              {misinfo.sample_texts.map((t, i) => (
                <li key={i} className="panel px-2.5 py-1.5">
                  · {t}
                </li>
              ))}
            </ul>
          )}
        </Section>
      )}
    </div>
  );
}
