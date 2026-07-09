import { Megaphone } from "lucide-react";
import { useState } from "react";
import { Modal } from "../../components/ui";
import {
  createCampaign,
  updateCampaign,
  type Campaign,
  type CampaignInput,
} from "../../lib/api";
import { useToast } from "../../lib/toast";

const PLATFORM_OPTIONS = ["instagram", "facebook", "x", "youtube", "linkedin"];
const STATUS_OPTIONS = ["draft", "active", "paused", "completed"];
const COLORS = ["#FF6A26", "#40C87A", "#4267B2", "#FF5C50", "#8E8F9A"];

function iso(daysFromNow: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  return d.toISOString().slice(0, 10);
}

/** Create/edit a campaign — goals, budget, audience, platforms, timeline. */
export function CampaignModal({
  politicianId,
  campaign,
  onClose,
  onSaved,
}: {
  politicianId: number;
  campaign: Campaign | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [form, setForm] = useState<CampaignInput>({
    name: campaign?.name ?? "",
    goal: campaign?.goal ?? "",
    description: campaign?.description ?? "",
    status: campaign?.status ?? "draft",
    budget_total: campaign?.budget_total ?? 0,
    budget_spent: campaign?.budget_spent ?? 0,
    audience: campaign?.audience ?? {},
    platforms: campaign?.platforms ?? ["instagram"],
    topics: campaign?.topics ?? [],
    color: campaign?.color ?? COLORS[0],
    start_date: campaign?.start_date ?? iso(0),
    end_date: campaign?.end_date ?? iso(30),
  });
  const [topicsText, setTopicsText] = useState((campaign?.topics ?? []).join(", "));
  const [segmentsText, setSegmentsText] = useState(
    (campaign?.audience.segments ?? []).join(", "),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = <K extends keyof CampaignInput>(key: K, value: CampaignInput[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const body: CampaignInput = {
      ...form,
      topics: topicsText.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean),
      audience: {
        ...form.audience,
        segments: segmentsText.split(",").map((s) => s.trim()).filter(Boolean),
      },
    };
    try {
      if (campaign) await updateCampaign(politicianId, campaign.id, body);
      else await createCampaign(politicianId, body);
      toast.push(campaign ? "Campaign updated" : "Campaign created", "success");
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title={campaign ? "Edit campaign" : "New campaign"}
      icon={<Megaphone size={18} className="text-pulse" />}
      onClose={onClose}
      maxWidth="max-w-2xl"
    >
      <form onSubmit={submit} className="space-y-4">
        <Field label="Name" id="c-name">
          <input
            id="c-name"
            value={form.name}
            onChange={(e) => set("name", e.target.value)}
            className="input w-full"
            placeholder="e.g. Monsoon Readiness Drive"
            required
            minLength={2}
          />
        </Field>

        <Field label="Goal" id="c-goal">
          <input
            id="c-goal"
            value={form.goal}
            onChange={(e) => set("goal", e.target.value)}
            className="input w-full"
            placeholder="What should this campaign achieve?"
          />
        </Field>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Start date" id="c-start">
            <input
              id="c-start"
              type="date"
              value={form.start_date}
              onChange={(e) => set("start_date", e.target.value)}
              className="input w-full"
              required
            />
          </Field>
          <Field label="End date" id="c-end">
            <input
              id="c-end"
              type="date"
              value={form.end_date}
              onChange={(e) => set("end_date", e.target.value)}
              className="input w-full"
              required
            />
          </Field>
          <Field label="Budget (₹)" id="c-budget">
            <input
              id="c-budget"
              type="number"
              min={0}
              value={form.budget_total}
              onChange={(e) => set("budget_total", Number(e.target.value))}
              className="input w-full"
            />
          </Field>
          <Field label="Spent so far (₹)" id="c-spent">
            <input
              id="c-spent"
              type="number"
              min={0}
              value={form.budget_spent}
              onChange={(e) => set("budget_spent", Number(e.target.value))}
              className="input w-full"
            />
          </Field>
        </div>

        <Field label="Platforms" id="c-platforms">
          <div className="flex flex-wrap gap-2">
            {PLATFORM_OPTIONS.map((p) => {
              const active = form.platforms?.includes(p) ?? false;
              return (
                <button
                  key={p}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    set(
                      "platforms",
                      active
                        ? (form.platforms ?? []).filter((x) => x !== p)
                        : [...(form.platforms ?? []), p],
                    )
                  }
                  className={`chip capitalize transition ${
                    active ? "bg-inverse text-onInverse" : "bg-surface2 text-coffee"
                  }`}
                >
                  {p}
                </button>
              );
            })}
          </div>
        </Field>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Topics (comma-separated)" id="c-topics">
            <input
              id="c-topics"
              value={topicsText}
              onChange={(e) => setTopicsText(e.target.value)}
              className="input w-full"
              placeholder="water, roads"
            />
          </Field>
          <Field label="Audience segments" id="c-segments">
            <input
              id="c-segments"
              value={segmentsText}
              onChange={(e) => setSegmentsText(e.target.value)}
              className="input w-full"
              placeholder="students, women"
            />
          </Field>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Status" id="c-status">
            <select
              id="c-status"
              value={form.status}
              onChange={(e) => set("status", e.target.value)}
              className="input w-full capitalize"
            >
              {STATUS_OPTIONS.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </Field>
          <Field label="Color" id="c-color">
            <div className="flex items-center gap-2 pt-1.5">
              {COLORS.map((col) => (
                <button
                  key={col}
                  type="button"
                  aria-label={`Color ${col}`}
                  aria-pressed={form.color === col}
                  onClick={() => set("color", col)}
                  className={`h-7 w-7 rounded-full transition ${
                    form.color === col ? "ring-2 ring-ink ring-offset-2 ring-offset-surface" : ""
                  }`}
                  style={{ background: col }}
                />
              ))}
            </div>
          </Field>
        </div>

        {error && (
          <p role="alert" className="rounded-xl bg-coral/10 p-3 t-body-sm text-coral">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2 border-t border-line pt-4">
          <button type="button" onClick={onClose} className="btn-ghost">
            Cancel
          </button>
          <button type="submit" disabled={busy || !form.name.trim()} className="btn-dark disabled:opacity-40">
            {busy ? "Saving…" : campaign ? "Save changes" : "Create campaign"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function Field({ label, id, children }: { label: string; id: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="t-label mb-1.5 block">
        {label}
      </label>
      {children}
    </div>
  );
}
