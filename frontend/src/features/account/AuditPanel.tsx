import { ScrollText } from "lucide-react";
import { Badge, EmptyState, ErrorState, Section, SkeletonCard } from "../../components/ui";
import { getAuditTrail } from "../../lib/api";
import { fmtDateTime } from "../../lib/format";
import { useData } from "../../lib/useData";

export function AuditPanel() {
  const { data, loading, error, reload } = useData(() => getAuditTrail(), "audit");

  return (
    <Section
      title={
        <span className="flex items-center gap-2">
          <ScrollText size={17} className="text-pulse" /> Audit log
        </span>
      }
    >
      {loading && !data && <SkeletonCard lines={5} className="border-0 shadow-none" />}
      {error && <ErrorState message={error} onRetry={reload} />}
      {data &&
        (data.length === 0 ? (
          <EmptyState
            icon={ScrollText}
            title="Nothing logged yet"
            hint="Every mutating action (profile edits, invites, key creation, campaign changes) is recorded here."
            className="border-0 shadow-none"
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-line text-left t-label">
                  <th className="py-2.5 font-semibold">Action</th>
                  <th className="py-2.5 font-semibold">Actor</th>
                  <th className="py-2.5 font-semibold">Detail</th>
                  <th className="py-2.5 text-right font-semibold">When</th>
                </tr>
              </thead>
              <tbody>
                {data.map((row) => (
                  <tr key={row.id} className="border-b border-line/60 last:border-0">
                    <td className="py-2.5">
                      <Badge tone="neutral">{row.action}</Badge>
                    </td>
                    <td className="py-2.5 text-coffee">{row.actor}</td>
                    <td className="max-w-[280px] truncate py-2.5 text-coffee" title={row.detail ?? ""}>
                      {row.detail ?? (row.entity ? `${row.entity} #${row.entity_id ?? ""}` : "—")}
                    </td>
                    <td className="tabular py-2.5 text-right t-caption">
                      {fmtDateTime(row.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
    </Section>
  );
}
