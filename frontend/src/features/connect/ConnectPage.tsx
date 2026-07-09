import { AtSign, RefreshCcw, ShieldCheck, Zap } from "lucide-react";
import { Section } from "../../components/ui";
import { PageHeader } from "../../layout/PageHeader";

const BASE = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000";

// One-time account linking. In demo mode the backend returns 400 (Meta not
// configured); once credentials are set and USE_FAKE_CLIENTS=false, this
// kicks off real OAuth.
export default function ConnectPage() {
  return (
    <div className="max-w-xl space-y-5">
      <PageHeader
        title="Connect Instagram"
        subtitle="Link the politician's Instagram Business/Creator account once — LOKA handles the rest."
      />

      <Section title="How it works">
        <ul className="space-y-3.5">
          <Step
            icon={<AtSign size={16} />}
            title="One-time OAuth"
            body="You approve access once; no further logins are ever needed."
          />
          <Step
            icon={<RefreshCcw size={16} />}
            title="Automatic ingestion"
            body="Posts, comments, @-mentions and insights are pulled every 30 minutes by a background worker."
          />
          <Step
            icon={<ShieldCheck size={16} />}
            title="Tokens encrypted at rest"
            body="Access tokens are Fernet-encrypted and never logged. Token health is monitored continuously."
          />
        </ul>
        <a href={`${BASE}/api/auth/meta/connect`} className="btn-accent mt-5">
          <Zap size={15} /> Connect Instagram account
        </a>
        <p className="t-caption mt-3">
          Demo mode (USE_FAKE_CLIENTS=true) uses synthetic data and this button is disabled
          server-side. See{" "}
          <code className="rounded bg-surface2 px-1">docs/CONNECT_INSTAGRAM.md</code> to go live
          (incl. the no-Facebook-Page Instagram-Login path).
        </p>
      </Section>
    </div>
  );
}

function Step({ icon, title, body }: { icon: React.ReactNode; title: string; body: string }) {
  return (
    <li className="flex gap-3">
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-pulse/15 text-pulse">
        {icon}
      </span>
      <div>
        <div className="text-sm font-semibold text-ink">{title}</div>
        <div className="t-body-sm text-coffee">{body}</div>
      </div>
    </li>
  );
}
