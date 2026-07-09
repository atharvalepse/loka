import { KeyRound, LogIn, ShieldCheck, UserPlus } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Skeleton } from "../../components/ui";
import { getAuthConfig, login, registerUser, setToken } from "../../lib/api";
import { useData } from "../../lib/useData";

/** Sign in (with TOTP when enabled) or bootstrap the first admin account. */
export default function LoginPage() {
  const navigate = useNavigate();
  const config = useData(() => getAuthConfig(), "auth-config");
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [totp, setTotp] = useState("");
  const [needsTotp, setNeedsTotp] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mode === "register") {
        await registerUser(email.trim(), password);
        // Fall through to sign the new admin in immediately.
      }
      const result = await login(email.trim(), password, totp || undefined);
      setToken(result.access_token);
      navigate("/");
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.toLowerCase().includes("2fa")) setNeedsTotp(true);
      setError(msg);
    } finally {
      setBusy(false);
    }
  }

  if (config.loading && !config.data)
    return (
      <div className="card p-8">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="mt-4 h-10 w-full" />
        <Skeleton className="mt-2 h-10 w-full" />
      </div>
    );

  // Demo mode: the workspace is open — no login required.
  if (config.data && !config.data.auth_enabled)
    return (
      <div className="card p-8 text-center">
        <span className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-leaf/15 text-leaf">
          <ShieldCheck size={22} />
        </span>
        <h1 className="t-h2">Sign-in is switched off</h1>
        <p className="t-body-sm mx-auto mt-2 max-w-sm text-coffee">
          This instance runs in open demo mode (<code>AUTH_ENABLED=false</code>). Set{" "}
          <code>AUTH_ENABLED=true</code> in the backend environment to require accounts, roles and
          2FA.
        </p>
        <Link to="/" className="btn-dark mt-6 inline-flex">
          Enter the workspace
        </Link>
      </div>
    );

  const bootstrap = config.data?.bootstrap_open ?? false;

  return (
    <div className="card p-6 sm:p-8">
      <h1 className="t-h1">{mode === "register" ? "Create the admin account" : "Sign in"}</h1>
      <p className="t-subhead mt-2">
        {mode === "register"
          ? "First account on this instance — it becomes the workspace admin."
          : "Welcome back. Your session is scoped to the leaders you're permitted to see."}
      </p>

      <form onSubmit={submit} className="mt-6 space-y-4">
        <div>
          <label htmlFor="li-email" className="t-label mb-1.5 block">
            Email
          </label>
          <input
            id="li-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="input w-full"
            required
          />
        </div>
        <div>
          <label htmlFor="li-password" className="t-label mb-1.5 block">
            Password
          </label>
          <input
            id="li-password"
            type="password"
            autoComplete={mode === "register" ? "new-password" : "current-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="input w-full"
            minLength={8}
            required
          />
        </div>
        {(needsTotp || totp) && mode === "login" && (
          <div>
            <label htmlFor="li-totp" className="t-label mb-1.5 block">
              <KeyRound size={12} className="mr-1 inline" /> Two-factor code
            </label>
            <input
              id="li-totp"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={totp}
              onChange={(e) => setTotp(e.target.value.replace(/\D/g, ""))}
              className="input w-36 text-center tabular"
              placeholder="000000"
            />
          </div>
        )}
        {error && (
          <p role="alert" className="rounded-xl bg-coral/10 p-3 t-body-sm text-coral">
            {error}
          </p>
        )}
        <button type="submit" disabled={busy} className="btn-dark w-full disabled:opacity-50">
          {mode === "register" ? <UserPlus size={15} /> : <LogIn size={15} />}
          {busy ? "Working…" : mode === "register" ? "Create account & sign in" : "Sign in"}
        </button>
      </form>

      {bootstrap && (
        <button
          onClick={() => setMode((m) => (m === "login" ? "register" : "login"))}
          className="t-body-sm mt-4 w-full text-center text-pulse transition hover:text-ink"
        >
          {mode === "login"
            ? "First run? Create the admin account →"
            : "← Back to sign in"}
        </button>
      )}
      <p className="t-caption mt-4 text-center">
        Team members are invited from Account → Team by an admin.
      </p>
    </div>
  );
}
