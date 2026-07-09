import { Check, CreditCard } from "lucide-react";
import { Badge, ErrorState, MeterBar, Section, SkeletonCard } from "../../components/ui";
import { changePlan, getBilling } from "../../lib/api";
import { fmtNum } from "../../lib/format";
import { useToast } from "../../lib/toast";
import { useData } from "../../lib/useData";

export function BillingPanel() {
  const toast = useToast();
  const { data, loading, error, reload } = useData(() => getBilling(), "billing");

  if (loading && !data) return <SkeletonCard lines={6} />;
  if (error || !data) return <ErrorState message={error} onRetry={reload} />;

  const current = data.plans.find((p) => p.key === data.plan);
  const usagePct = current ? Math.min(100, (100 * data.usage_mentions_30d) / current.mention_limit) : 0;

  return (
    <div className="space-y-4">
      <Section
        title={
          <span className="flex items-center gap-2">
            <CreditCard size={17} className="text-pulse" /> Usage this month
          </span>
        }
      >
        <div className="grid gap-5 sm:grid-cols-2">
          <MeterBar
            label={`Mentions · ${fmtNum(data.usage_mentions_30d)} of ${fmtNum(current?.mention_limit ?? 0)}`}
            value={usagePct}
            display={`${Math.round(usagePct)}%`}
            colorClass={usagePct > 90 ? "bg-coral" : "bg-leaf"}
          />
          <MeterBar
            label={`Seats · ${data.seats_used} of ${current?.seats ?? 0}`}
            value={current ? (100 * data.seats_used) / current.seats : 0}
            display={`${data.seats_used}/${current?.seats ?? 0}`}
          />
        </div>
        {data.payment_provider === "none" && (
          <p className="t-caption mt-4">
            No payment provider configured — plan switching is free in demo mode. Stripe/Razorpay
            slots into <code className="rounded bg-surface2 px-1">app.clients</code> when you go
            live.
          </p>
        )}
      </Section>

      <div className="grid gap-4 lg:grid-cols-3">
        {data.plans.map((p) => {
          const active = p.key === data.plan;
          return (
            <Section
              key={p.key}
              title={
                <span className="flex items-center gap-2">
                  {p.name}
                  {active && <Badge tone="positive">current</Badge>}
                </span>
              }
              className={active ? "ring-1 ring-pulse/40" : ""}
            >
              <div className="t-data text-3xl text-ink">
                {p.price_inr === 0 ? "Free" : `₹${fmtNum(p.price_inr)}`}
                {p.price_inr > 0 && <span className="t-caption font-normal"> /month</span>}
              </div>
              <ul className="mt-4 space-y-2">
                <Feature text={`${fmtNum(p.mention_limit)} mentions / month`} />
                <Feature text={`${p.seats} team seats`} />
                {p.features.map((f) => (
                  <Feature key={f} text={f} />
                ))}
              </ul>
              {!active && (
                <button
                  onClick={async () => {
                    try {
                      await changePlan(p.key);
                      toast.push(`Switched to the ${p.name} plan`, "success");
                      reload();
                    } catch (e) {
                      toast.push(String(e instanceof Error ? e.message : e), "error");
                    }
                  }}
                  className="btn-dark mt-5 w-full"
                >
                  Switch to {p.name}
                </button>
              )}
            </Section>
          );
        })}
      </div>
    </div>
  );
}

function Feature({ text }: { text: string }) {
  return (
    <li className="flex items-start gap-2 t-body-sm text-coffee">
      <Check size={15} className="mt-0.5 shrink-0 text-leaf" aria-hidden />
      {text}
    </li>
  );
}
