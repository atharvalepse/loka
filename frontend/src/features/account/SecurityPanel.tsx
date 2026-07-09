import { KeyRound, MonitorSmartphone, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { Badge, EmptyState, ErrorState, Section, SkeletonCard } from "../../components/ui";
import {
  changePassword,
  disable2fa,
  getProfile,
  getSessions,
  revokeSession,
  setup2fa,
  verify2fa,
} from "../../lib/api";
import { timeAgo } from "../../lib/format";
import { useToast } from "../../lib/toast";
import { useData } from "../../lib/useData";

export function SecurityPanel() {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <PasswordCard />
      <TwoFactorCard />
      <SessionsCard />
    </div>
  );
}

function PasswordCard() {
  const toast = useToast();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const mismatch = confirm.length > 0 && next !== confirm;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (mismatch || next.length < 8) return;
    setBusy(true);
    try {
      await changePassword(current, next);
      toast.push("Password changed", "success");
      setCurrent("");
      setNext("");
      setConfirm("");
    } catch (err) {
      toast.push(String(err instanceof Error ? err.message : err), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section
      title={
        <span className="flex items-center gap-2">
          <KeyRound size={17} className="text-pulse" /> Password
        </span>
      }
    >
      <form onSubmit={submit} className="space-y-3">
        <div>
          <label htmlFor="pw-current" className="t-label mb-1.5 block">
            Current password
          </label>
          <input
            id="pw-current"
            type="password"
            autoComplete="current-password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            className="input w-full"
          />
        </div>
        <div>
          <label htmlFor="pw-new" className="t-label mb-1.5 block">
            New password
          </label>
          <input
            id="pw-new"
            type="password"
            autoComplete="new-password"
            value={next}
            onChange={(e) => setNext(e.target.value)}
            className="input w-full"
            minLength={8}
          />
          <p className="t-caption mt-1">At least 8 characters.</p>
        </div>
        <div>
          <label htmlFor="pw-confirm" className="t-label mb-1.5 block">
            Confirm new password
          </label>
          <input
            id="pw-confirm"
            type="password"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            className="input w-full"
            aria-invalid={mismatch}
          />
          {mismatch && (
            <p role="alert" className="t-caption mt-1 text-coral">
              Passwords don't match.
            </p>
          )}
        </div>
        <button
          type="submit"
          disabled={busy || mismatch || next.length < 8}
          className="btn-dark disabled:opacity-40"
        >
          {busy ? "Changing…" : "Change password"}
        </button>
      </form>
    </Section>
  );
}

function TwoFactorCard() {
  const toast = useToast();
  const profile = useData(() => getProfile(), "2fa-profile");
  const [setup, setSetup] = useState<{ secret: string; otpauth_uri: string } | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);

  if (profile.loading && !profile.data) return <SkeletonCard lines={4} />;
  if (profile.error || !profile.data)
    return <ErrorState message={profile.error} onRetry={profile.reload} />;

  const enabled = profile.data.two_factor_enabled;

  async function start() {
    setBusy(true);
    try {
      setSetup(await setup2fa());
    } catch (err) {
      toast.push(String(err instanceof Error ? err.message : err), "error");
    } finally {
      setBusy(false);
    }
  }

  async function confirm(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await verify2fa(code);
      toast.push("Two-factor authentication enabled", "success");
      setSetup(null);
      setCode("");
      profile.reload();
    } catch (err) {
      toast.push(String(err instanceof Error ? err.message : err), "error");
    } finally {
      setBusy(false);
    }
  }

  async function turnOff(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await disable2fa(code);
      toast.push("Two-factor authentication disabled", "success");
      setCode("");
      profile.reload();
    } catch (err) {
      toast.push(String(err instanceof Error ? err.message : err), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section
      title={
        <span className="flex items-center gap-2">
          <ShieldCheck size={17} className="text-pulse" /> Two-factor authentication
          <Badge tone={enabled ? "positive" : "neutral"}>{enabled ? "on" : "off"}</Badge>
        </span>
      }
    >
      {enabled ? (
        <form onSubmit={turnOff} className="space-y-3">
          <p className="t-body-sm text-coffee">
            Your account requires an authenticator code at sign-in. Enter a current code to turn
            it off.
          </p>
          <CodeInput code={code} setCode={setCode} />
          <button
            type="submit"
            disabled={busy || code.length < 6}
            className="btn-ghost text-coral disabled:opacity-40"
          >
            Disable 2FA
          </button>
        </form>
      ) : setup ? (
        <form onSubmit={confirm} className="space-y-3">
          <p className="t-body-sm text-coffee">
            Add this secret to your authenticator app (Google Authenticator, 1Password, Authy),
            then enter the 6-digit code it shows.
          </p>
          <div className="panel p-3">
            <div className="t-label mb-1">Secret</div>
            <code className="break-all text-sm text-ink">{setup.secret}</code>
          </div>
          <CodeInput code={code} setCode={setCode} />
          <button type="submit" disabled={busy || code.length < 6} className="btn-dark disabled:opacity-40">
            {busy ? "Verifying…" : "Verify & enable"}
          </button>
        </form>
      ) : (
        <div className="space-y-3">
          <p className="t-body-sm text-coffee">
            Protect the workspace with a time-based code from an authenticator app (TOTP,
            RFC 6238).
          </p>
          <button onClick={start} disabled={busy} className="btn-dark disabled:opacity-40">
            {busy ? "Preparing…" : "Set up 2FA"}
          </button>
        </div>
      )}
    </Section>
  );
}

function CodeInput({ code, setCode }: { code: string; setCode: (v: string) => void }) {
  return (
    <div>
      <label htmlFor="totp-code" className="t-label mb-1.5 block">
        6-digit code
      </label>
      <input
        id="totp-code"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        value={code}
        onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
        className="input w-36 text-center tabular"
        placeholder="000000"
      />
    </div>
  );
}

function SessionsCard() {
  const toast = useToast();
  const { data, loading, error, reload } = useData(() => getSessions(), "sessions");

  return (
    <Section
      title={
        <span className="flex items-center gap-2">
          <MonitorSmartphone size={17} className="text-pulse" /> Active sessions
        </span>
      }
      className="lg:col-span-2"
    >
      {loading && !data && <SkeletonCard lines={3} className="border-0 shadow-none" />}
      {error && <ErrorState message={error} onRetry={reload} />}
      {data &&
        (data.length === 0 ? (
          <EmptyState
            icon={MonitorSmartphone}
            title="No recorded sessions"
            hint="Sessions appear here after signing in with auth enabled (AUTH_ENABLED=true). The open demo doesn't log in."
            className="border-0 shadow-none"
          />
        ) : (
          <ul className="divide-y divide-line/60">
            {data.map((s) => (
              <li key={s.id} className="flex items-center gap-3 py-3">
                <MonitorSmartphone size={18} className="shrink-0 text-mocha" aria-hidden />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-ink">
                    {s.user_agent ?? "Unknown device"}
                    {s.current && <Badge tone="positive" className="ml-2">this device</Badge>}
                  </div>
                  <div className="t-caption">
                    {s.ip ?? "unknown IP"} · active {timeAgo(s.last_seen_at)}
                  </div>
                </div>
                {!s.current && (
                  <button
                    onClick={async () => {
                      try {
                        await revokeSession(s.id);
                        toast.push("Session revoked", "success");
                        reload();
                      } catch (e) {
                        toast.push(String(e instanceof Error ? e.message : e), "error");
                      }
                    }}
                    className="btn-ghost !px-3 !py-1.5 text-xs text-coral"
                  >
                    Revoke
                  </button>
                )}
              </li>
            ))}
          </ul>
        ))}
    </Section>
  );
}
