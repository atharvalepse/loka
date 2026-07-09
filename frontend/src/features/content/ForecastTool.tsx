import { ErrorState, Section, SkeletonChart } from "../../components/ui";
import { getForecast } from "../../lib/api";
import { useChartTheme } from "../../lib/chartTheme";
import { useData } from "../../lib/useData";

/** Least-squares sentiment forecast rendered as a history/forecast bar strip. */
export function ForecastTool({ id }: { id: number }) {
  const ct = useChartTheme();
  const { data, loading, error, reload } = useData(() => getForecast(id), id);
  if (loading && !data) return <SkeletonChart height={160} />;
  if (error || !data) return <ErrorState message={error} onRetry={reload} />;

  return (
    <Section
      title={`Sentiment forecast · trend ${data.direction} (${data.slope_per_day}/day)`}
      action={
        <span className="t-body-sm text-mocha">30-day projection: {data.projected_30d}/100</span>
      }
    >
      <div className="flex h-40 items-end gap-1">
        {data.points.map((p, i) => (
          <div
            key={i}
            title={`${p.day}: ${p.score}`}
            className="flex-1 rounded-t transition-all"
            style={{
              height: `${p.score}%`,
              background: p.kind === "forecast" ? ct.accent : ct.neu,
              opacity: p.kind === "forecast" ? 0.75 : 1,
            }}
          />
        ))}
      </div>
      <div className="mt-3 flex gap-4 t-caption">
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2 w-2 rounded-full" style={{ background: ct.neu }} />
          history
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2 w-2 rounded-full" style={{ background: ct.accent }} />
          forecast
        </span>
      </div>
    </Section>
  );
}
