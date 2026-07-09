import { NotebookPen } from "lucide-react";
import { useState } from "react";
import { Badge, NoAccount, Section } from "../../components/ui";
import { PageHeader } from "../../layout/PageHeader";
import { postGroundInput, type GroundInputResult } from "../../lib/api";
import { usePolitician } from "../../lib/PoliticianContext";
import { useToast } from "../../lib/toast";

/** Manual field-intel entry — flows through the same NLP pipeline as social mentions. */
export default function GroundReportPage() {
  const { selected } = usePolitician();
  const toast = useToast();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<GroundInputResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const header = (
    <PageHeader
      title="Ground intelligence"
      subtitle="Log what your team hears on the ground — WhatsApp, door-to-door, local press. It flows through the same sentiment, topic and geo pipeline as social mentions."
    />
  );

  if (!selected)
    return (
      <div className="max-w-xl">
        {header}
        <NoAccount />
      </div>
    );

  async function submit() {
    if (!text.trim() || !selected) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const r = await postGroundInput(selected.id, text.trim());
      setResult(r);
      setText("");
      toast.push("Ground report saved and classified", "success");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-xl space-y-5">
      {header}

      <Section title="New report">
        <label className="sr-only" htmlFor="ground-text">
          Ground report text
        </label>
        <textarea
          id="ground-text"
          className="input h-32 w-full !rounded-xl"
          placeholder="e.g. Angry crowd about water shortage in Pune ward 12 today"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button
          onClick={submit}
          disabled={busy || !text.trim()}
          className="btn-accent mt-3 disabled:opacity-50"
        >
          <NotebookPen size={15} />
          {busy ? "Saving…" : "Add ground report"}
        </button>
        {error && (
          <p role="alert" className="mt-3 rounded-xl bg-coral/10 p-3 t-body-sm text-coral">
            {error}
          </p>
        )}
      </Section>

      {result && (
        <Section title="Classified" className="border-leaf/30">
          <div className="flex flex-wrap items-center gap-2 text-sm text-ink">
            Saved.
            {result.sentiment_label && (
              <>
                Sentiment: <Badge tone={result.sentiment_label === "positive" ? "positive" : result.sentiment_label === "negative" ? "negative" : "neutral"}>{result.sentiment_label}</Badge>
              </>
            )}
            {result.inferred_city && (
              <>
                · city: <strong>{result.inferred_city}</strong>
              </>
            )}
            {result.topics.length > 0 && (
              <span className="flex flex-wrap gap-1.5">
                · {result.topics.map((t) => (
                  <Badge key={t} tone="accent">
                    #{t}
                  </Badge>
                ))}
              </span>
            )}
          </div>
        </Section>
      )}
    </div>
  );
}
