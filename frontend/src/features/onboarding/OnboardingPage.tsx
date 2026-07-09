import { ArrowLeft, ArrowRight, Check, Rocket, Sparkles } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { generateContentPlan, setupWorkspace } from "../../lib/api";
import { platformMeta } from "../../lib/labels";
import { useToast } from "../../lib/toast";

const STEPS = ["Leader profile", "Connect channels", "Starter kit", "Launch"] as const;

const HANDLE_PLATFORMS = ["instagram", "facebook", "x", "youtube", "linkedin"] as const;

const INDIAN_STATES = [
  "Andhra Pradesh", "Assam", "Bihar", "Chhattisgarh", "Delhi", "Goa", "Gujarat",
  "Haryana", "Himachal Pradesh", "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh",
  "Maharashtra", "Odisha", "Punjab", "Rajasthan", "Tamil Nadu", "Telangana",
  "Uttar Pradesh", "Uttarakhand", "West Bengal",
];

/** First-run wizard: workspace → channels → starter kit → launch. */
export default function OnboardingPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [constituency, setConstituency] = useState("");
  const [state, setState] = useState("");
  const [handles, setHandles] = useState<Record<string, string>>({});
  const [wantPlan, setWantPlan] = useState(true);

  const connectedCount = Object.values(handles).filter((h) => h.trim()).length;

  async function launch() {
    setBusy(true);
    setError(null);
    try {
      const result = await setupWorkspace({
        name: name.trim(),
        constituency: constituency.trim() || undefined,
        state: state || undefined,
        handles,
      });
      if (wantPlan) {
        try {
          await generateContentPlan(result.politician_id, 4);
        } catch {
          /* plan generation is best-effort during onboarding */
        }
      }
      // Select the new workspace before entering the shell.
      try {
        localStorage.setItem("loka-selected-politician", String(result.politician_id));
      } catch {
        /* ignore */
      }
      toast.push(`Workspace “${result.name}” is live`, "success");
      navigate("/");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  return (
    <div className="card p-6 sm:p-8">
      {/* Progress */}
      <ol className="mb-8 flex items-center gap-2" aria-label="Setup progress">
        {STEPS.map((label, i) => (
          <li key={label} className="flex flex-1 items-center gap-2">
            <span
              aria-current={i === step ? "step" : undefined}
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold transition ${
                i < step
                  ? "bg-leaf text-white"
                  : i === step
                    ? "bg-pulse text-white"
                    : "bg-surface2 text-mocha"
              }`}
            >
              {i < step ? <Check size={14} /> : i + 1}
            </span>
            <span
              className={`hidden truncate text-xs font-medium sm:block ${
                i === step ? "text-ink" : "text-mocha"
              }`}
            >
              {label}
            </span>
            {i < STEPS.length - 1 && <span className="h-px flex-1 bg-line" />}
          </li>
        ))}
      </ol>

      {/* Step 1 — leader profile */}
      {step === 0 && (
        <div className="space-y-4">
          <div>
            <h1 className="t-h1">Who are we working for?</h1>
            <p className="t-subhead mt-2">
              LOKA becomes the 24/7 AI strategist for this leader — every module is scoped to
              their constituency.
            </p>
          </div>
          <div>
            <label htmlFor="ob-name" className="t-label mb-1.5 block">
              Leader's name *
            </label>
            <input
              id="ob-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="input w-full"
              placeholder="e.g. Asha Deshpande"
              autoFocus
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="ob-constituency" className="t-label mb-1.5 block">
                Constituency
              </label>
              <input
                id="ob-constituency"
                value={constituency}
                onChange={(e) => setConstituency(e.target.value)}
                className="input w-full"
                placeholder="e.g. Pune Cantonment"
              />
            </div>
            <div>
              <label htmlFor="ob-state" className="t-label mb-1.5 block">
                State
              </label>
              <select
                id="ob-state"
                value={state}
                onChange={(e) => setState(e.target.value)}
                className="input w-full"
              >
                <option value="">Select…</option>
                {INDIAN_STATES.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </div>
          </div>
        </div>
      )}

      {/* Step 2 — channels */}
      {step === 1 && (
        <div className="space-y-4">
          <div>
            <h1 className="t-h1">Connect the channels</h1>
            <p className="t-subhead mt-2">
              Add the handles LOKA should listen to. All optional — you can add more later on the
              Connections page. Demo mode links instantly; live OAuth kicks in once provider
              credentials are configured.
            </p>
          </div>
          <div className="space-y-2.5">
            {HANDLE_PLATFORMS.map((p) => (
              <div key={p} className="flex items-center gap-3">
                <span className="flex w-32 shrink-0 items-center gap-2 text-sm text-coffee">
                  <span className={`h-2.5 w-2.5 rounded-full ${platformMeta(p).dot}`} />
                  {platformMeta(p).label}
                </span>
                <label htmlFor={`ob-h-${p}`} className="sr-only">
                  {platformMeta(p).label} handle
                </label>
                <input
                  id={`ob-h-${p}`}
                  value={handles[p] ?? ""}
                  onChange={(e) => setHandles((h) => ({ ...h, [p]: e.target.value }))}
                  className="input min-w-0 flex-1"
                  placeholder="@handle"
                />
              </div>
            ))}
          </div>
          <p className="t-caption">
            {connectedCount === 0
              ? "No channels yet — that's fine, you can skip this."
              : `${connectedCount} channel${connectedCount === 1 ? "" : "s"} will be connected.`}
          </p>
        </div>
      )}

      {/* Step 3 — starter kit */}
      {step === 2 && (
        <div className="space-y-4">
          <div>
            <h1 className="t-h1">Starter kit</h1>
            <p className="t-subhead mt-2">
              Give the workspace a running start so the first session already feels useful.
            </p>
          </div>
          <button
            onClick={() => setWantPlan((w) => !w)}
            role="checkbox"
            aria-checked={wantPlan}
            className={`flex w-full items-start gap-3 rounded-xl border p-4 text-left transition ${
              wantPlan
                ? "border-pulse/50 bg-pulse/10"
                : "border-line bg-surface2/40 hover:border-pulse/30"
            }`}
          >
            <span
              className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md ${
                wantPlan ? "bg-pulse text-white" : "border border-line"
              }`}
            >
              {wantPlan && <Check size={13} />}
            </span>
            <span>
              <span className="flex items-center gap-1.5 text-sm font-semibold text-ink">
                <Sparkles size={14} className="text-pulse" /> Generate a 4-week AI content plan
              </span>
              <span className="t-body-sm mt-1 block text-coffee">
                A channel-by-channel calendar grounded in what people are discussing — review it
                on the Content board and push items through approval.
              </span>
            </span>
          </button>
          <div className="panel p-4">
            <div className="t-label mb-2">Also happening automatically</div>
            <ul className="space-y-1.5 t-body-sm text-coffee">
              <li>· Listening starts across every connected channel</li>
              <li>· Sentiment, emotions and narratives populate the dashboards</li>
              <li>· Crisis detection arms itself against the leader's own baseline</li>
            </ul>
          </div>
        </div>
      )}

      {/* Step 4 — launch */}
      {step === 3 && (
        <div className="space-y-4 text-center">
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-pulse to-coral text-white shadow-lift">
            <Rocket size={28} />
          </span>
          <h1 className="t-h1">Ready to launch</h1>
          <div className="panel mx-auto max-w-sm space-y-1.5 p-4 text-left t-body-sm text-coffee">
            <div>
              <span className="text-mocha">Leader:</span>{" "}
              <strong className="text-ink">{name || "—"}</strong>
            </div>
            <div>
              <span className="text-mocha">Constituency:</span>{" "}
              {constituency || "—"}
              {state ? `, ${state}` : ""}
            </div>
            <div>
              <span className="text-mocha">Channels:</span> {connectedCount || "none yet"}
            </div>
            <div>
              <span className="text-mocha">Starter plan:</span> {wantPlan ? "4 weeks" : "skipped"}
            </div>
          </div>
          {error && (
            <p role="alert" className="mx-auto max-w-sm rounded-xl bg-coral/10 p-3 t-body-sm text-coral">
              {error}
            </p>
          )}
        </div>
      )}

      {/* Nav buttons */}
      <div className="mt-8 flex items-center justify-between border-t border-line pt-5">
        <button
          onClick={() => setStep((s) => Math.max(0, s - 1))}
          disabled={step === 0 || busy}
          className="btn-ghost disabled:invisible"
        >
          <ArrowLeft size={15} /> Back
        </button>
        {step < STEPS.length - 1 ? (
          <button
            onClick={() => setStep((s) => s + 1)}
            disabled={step === 0 && name.trim().length < 2}
            className="btn-dark disabled:opacity-40"
          >
            Continue <ArrowRight size={15} />
          </button>
        ) : (
          <button onClick={launch} disabled={busy} className="btn-accent disabled:opacity-60">
            <Rocket size={15} /> {busy ? "Setting up your workspace…" : "Launch workspace"}
          </button>
        )}
      </div>
    </div>
  );
}
