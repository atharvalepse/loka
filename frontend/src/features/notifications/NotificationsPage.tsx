import { BellOff, CheckCheck } from "lucide-react";
import { Link } from "react-router-dom";
import {
  Badge,
  EmptyState,
  ErrorState,
  NoAccount,
  SkeletonCard,
} from "../../components/ui";
import { PageHeader } from "../../layout/PageHeader";
import { getNotifications, markNotificationsRead } from "../../lib/api";
import { timeAgo } from "../../lib/format";
import type { ToneKey } from "../../lib/labels";
import { usePolitician } from "../../lib/PoliticianContext";
import { useToast } from "../../lib/toast";
import { useData } from "../../lib/useData";

const KIND_TONE: Record<string, ToneKey> = {
  approval: "warn",
  publishing: "accent",
  automation: "neutral",
  report: "positive",
  team: "neutral",
  system: "inverse",
};

export default function NotificationsPage() {
  const { selected } = usePolitician();
  const toast = useToast();
  const { data, loading, error, reload } = useData(
    () => getNotifications(selected!.id),
    selected?.id,
  );

  const header = (
    <PageHeader
      title="Notifications"
      subtitle="Approvals, publishing results, automation reports and system events."
      actions={
        selected && (data?.unread ?? 0) > 0 ? (
          <button
            onClick={async () => {
              await markNotificationsRead(selected.id);
              toast.push("All notifications marked read", "success");
              reload();
            }}
            className="btn-ghost"
          >
            <CheckCheck size={15} /> Mark all read
          </button>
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
      <div className="space-y-5">
        {header}
        <SkeletonCard lines={6} />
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
    <div className="max-w-3xl space-y-5">
      {header}

      {data.items.length === 0 ? (
        <EmptyState
          icon={BellOff}
          title="No notifications"
          hint="Workflow events land here — approvals, publish results and automation reports."
        />
      ) : (
        <ul className="card divide-y divide-line/60 p-0">
          {data.items.map((n) => (
            <li key={n.id} className={`flex gap-3 px-5 py-4 ${n.read ? "opacity-60" : ""}`}>
              <Badge tone={KIND_TONE[n.kind] ?? "neutral"} className="mt-0.5 h-fit shrink-0">
                {n.kind}
              </Badge>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-ink">{n.title}</div>
                {n.body && <p className="t-body-sm mt-0.5 text-coffee">{n.body}</p>}
                <div className="t-caption mt-1 flex items-center gap-3">
                  <span>{timeAgo(n.created_at)}</span>
                  {n.link && (
                    <Link to={n.link} className="font-semibold text-pulse hover:text-ink">
                      Open →
                    </Link>
                  )}
                </div>
              </div>
              {!n.read && (
                <button
                  onClick={async () => {
                    await markNotificationsRead(selected.id, [n.id]);
                    reload();
                  }}
                  className="t-caption h-fit shrink-0 text-pulse transition hover:text-ink"
                >
                  Mark read
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
