import { UserPlus, Users } from "lucide-react";
import { useState } from "react";
import { Badge, EmptyState, ErrorState, Section, SkeletonCard } from "../../components/ui";
import {
  getTeam,
  inviteTeamMember,
  updateTeamMember,
  type TeamInvite,
} from "../../lib/api";
import { fmtDate } from "../../lib/format";
import { useToast } from "../../lib/toast";
import { useData } from "../../lib/useData";

const ROLES = ["viewer", "strategist", "admin"];

export function TeamPanel() {
  const toast = useToast();
  const { data, loading, error, reload } = useData(() => getTeam(), "team");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("strategist");
  const [busy, setBusy] = useState(false);
  const [invite, setInvite] = useState<TeamInvite | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.includes("@")) return;
    setBusy(true);
    try {
      setInvite(await inviteTeamMember(email.trim(), role));
      setEmail("");
      reload();
    } catch (err) {
      toast.push(String(err instanceof Error ? err.message : err), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <Section
        title={
          <span className="flex items-center gap-2">
            <UserPlus size={17} className="text-pulse" /> Invite a member
          </span>
        }
      >
        <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
          <div className="min-w-0 flex-1 sm:max-w-xs">
            <label htmlFor="invite-email" className="t-label mb-1.5 block">
              Email
            </label>
            <input
              id="invite-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="input w-full"
              placeholder="teammate@party.org"
            />
          </div>
          <div>
            <label htmlFor="invite-role" className="t-label mb-1.5 block">
              Role
            </label>
            <select
              id="invite-role"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="input capitalize"
            >
              {ROLES.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </div>
          <button type="submit" disabled={busy || !email.includes("@")} className="btn-dark disabled:opacity-40">
            {busy ? "Inviting…" : "Invite"}
          </button>
        </form>

        {invite && (
          <div className="mt-4 rounded-xl border border-leaf/30 bg-leaf/10 p-3.5 text-sm">
            <div className="font-semibold text-ink">
              {invite.email} added as {invite.role}.
            </div>
            <div className="t-body-sm mt-1 text-coffee">
              Temporary password (shown once):{" "}
              <code className="rounded bg-surface2 px-1.5 py-0.5 text-ink">
                {invite.temp_password}
              </code>
            </div>
          </div>
        )}
      </Section>

      <Section title="Members">
        {loading && !data && <SkeletonCard lines={3} className="border-0 shadow-none" />}
        {error && <ErrorState message={error} onRetry={reload} />}
        {data &&
          (data.length === 0 ? (
            <EmptyState icon={Users} title="No members yet" className="border-0 shadow-none" />
          ) : (
            <ul className="divide-y divide-line/60">
              {data.map((m) => (
                <li key={m.id} className="flex flex-wrap items-center gap-3 py-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-pulse to-coral text-xs font-bold text-white">
                    {(m.full_name ?? m.email).slice(0, 2).toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold text-ink">
                      {m.full_name ?? m.email}
                      {!m.is_active && <Badge tone="neutral" className="ml-2">deactivated</Badge>}
                    </div>
                    <div className="t-caption truncate">
                      {m.email} · joined {fmtDate(m.created_at)}
                    </div>
                  </div>
                  <label htmlFor={`role-${m.id}`} className="sr-only">
                    Role for {m.email}
                  </label>
                  <select
                    id={`role-${m.id}`}
                    value={m.role}
                    onChange={async (e) => {
                      try {
                        await updateTeamMember(m.id, { role: e.target.value });
                        toast.push("Role updated", "success");
                        reload();
                      } catch (err) {
                        toast.push(String(err instanceof Error ? err.message : err), "error");
                      }
                    }}
                    className="input !py-1.5 text-sm capitalize"
                  >
                    {ROLES.map((r) => (
                      <option key={r}>{r}</option>
                    ))}
                  </select>
                  <button
                    onClick={async () => {
                      try {
                        await updateTeamMember(m.id, { is_active: !m.is_active });
                        toast.push(m.is_active ? "Member deactivated" : "Member reactivated", "success");
                        reload();
                      } catch (err) {
                        toast.push(String(err instanceof Error ? err.message : err), "error");
                      }
                    }}
                    className={`btn-ghost !px-3 !py-1.5 text-xs ${m.is_active ? "text-coral" : "text-leaf"}`}
                  >
                    {m.is_active ? "Deactivate" : "Reactivate"}
                  </button>
                </li>
              ))}
            </ul>
          ))}
      </Section>
    </div>
  );
}
