import { ArrowUp, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Badge, NoAccount } from "../../components/ui";
import { askWarRoom, type WarRoomAnswer } from "../../lib/api";
import { CONFIDENCE_TONE } from "../../lib/labels";
import { usePolitician } from "../../lib/PoliticianContext";

const SUGGESTIONS = [
  "Why are people angry this week?",
  "What should I do tomorrow?",
  "Which wards need attention?",
  "What issues are trending?",
  "Which narratives are growing?",
];

interface Turn {
  question: string;
  answer?: WarRoomAnswer;
  error?: string;
  pending?: boolean;
}

export default function AssistantPage() {
  const { selected } = usePolitician();
  const [input, setInput] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const empty = turns.length === 0;

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns]);

  if (!selected) return <NoAccount />;

  async function ask(question: string) {
    const q = question.trim();
    if (!q || busy || !selected) return;
    setInput("");
    setBusy(true);
    const idx = turns.length;
    setTurns((t) => [...t, { question: q, pending: true }]);
    try {
      const answer = await askWarRoom(selected.id, q);
      setTurns((t) => t.map((turn, i) => (i === idx ? { question: q, answer } : turn)));
    } catch (e) {
      const msg = e instanceof Error ? e.message : "request failed";
      setTurns((t) => t.map((turn, i) => (i === idx ? { question: q, error: msg } : turn)));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-3.5rem)] max-w-3xl flex-col">
      {/* Conversation / hero area */}
      <div className="flex flex-1 flex-col">
        {empty ? (
          <div className="flex flex-1 flex-col items-center justify-center pb-4 text-center">
            <span className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-inverse text-onInverse shadow-lift">
              <Sparkles size={24} className="text-sun" />
            </span>
            <h1 className="t-display max-w-lg">
              Chat with your <span className="text-pulse">data</span>
            </h1>
            <p className="t-subhead mt-3 max-w-md">
              Ask anything about {selected.name.split(" ")[0]}'s constituency — sentiment,
              geography, crises and momentum. Every answer is grounded in live data.
            </p>
          </div>
        ) : (
          <div className="space-y-6 py-4" aria-live="polite">
            {turns.map((t, i) => (
              <div key={i} className="space-y-3">
                <div className="flex justify-end">
                  <div className="max-w-[80%] rounded-2xl rounded-tr-md bg-inverse px-4 py-2.5 text-sm text-onInverse shadow-soft">
                    {t.question}
                  </div>
                </div>
                {t.pending && (
                  <div className="card-soft flex items-center gap-2 p-4 t-body-sm text-mocha">
                    <Sparkles size={15} className="animate-pulse text-pulse" />
                    Analysing sentiment, geography and crisis signals…
                  </div>
                )}
                {t.error && (
                  <div role="alert" className="rounded-2xl bg-coral/10 p-4 t-body-sm text-coral">
                    Could not answer: {t.error}.{" "}
                    <button onClick={() => ask(t.question)} className="font-semibold underline">
                      Retry
                    </button>
                  </div>
                )}
                {t.answer && <AnswerCard a={t.answer} />}
              </div>
            ))}
            <div ref={endRef} />
          </div>
        )}
      </div>

      {/* Bottom composer */}
      <div className="sticky bottom-0 z-10 bg-gradient-to-t from-canvas via-canvas to-transparent pb-2 pt-3">
        {empty && (
          <div className="mb-3 flex flex-wrap justify-center gap-2">
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                onClick={() => ask(s)}
                className="rounded-full border border-line bg-surface px-3.5 py-1.5 text-sm text-coffee shadow-soft transition hover:-translate-y-px hover:border-pulse/40 hover:text-ink"
              >
                {s}
              </button>
            ))}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            ask(input);
          }}
          className="card rounded-[20px] p-2.5 shadow-lift"
        >
          <div className="flex items-center gap-2.5 px-2 py-1.5">
            <Sparkles size={18} className="shrink-0 text-pulse" />
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask LOKA anything…"
              aria-label="Ask LOKA"
              className="flex-1 bg-transparent text-[0.95rem] text-ink outline-none placeholder:text-mocha/70"
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              aria-label="Send"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-inverse text-onInverse shadow-soft transition hover:-translate-y-px hover:shadow-card disabled:opacity-35"
            >
              <ArrowUp size={18} strokeWidth={2.4} />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function AnswerCard({ a }: { a: WarRoomAnswer }) {
  return (
    <div className="card space-y-4 p-5">
      <p className="t-body text-ink">{a.explanation}</p>

      {a.evidence.length > 0 && (
        <div>
          <div className="t-label mb-2">Evidence</div>
          <div className="flex flex-wrap gap-2">
            {a.evidence.map((e, i) => (
              <span
                key={i}
                className="rounded-lg bg-surface2 px-3 py-1.5 text-xs text-ink"
                title={e.label}
              >
                <span className="font-semibold text-coffee">{e.label}:</span> {e.detail}
              </span>
            ))}
          </div>
        </div>
      )}

      {a.recommendations.length > 0 && (
        <div>
          <div className="t-label mb-2">Recommended actions</div>
          <ol className="space-y-2">
            {a.recommendations.map((r, i) => (
              <li key={i} className="flex gap-3 rounded-lg bg-surface2 px-3 py-2.5 t-body-sm text-ink">
                <span className="t-data text-pulse">{i + 1}</span>
                <span>{r}</span>
              </li>
            ))}
          </ol>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 border-t border-line pt-3 t-caption">
        <Badge tone={CONFIDENCE_TONE[a.confidence_label] ?? "neutral"}>
          {a.confidence_label} confidence · {Math.round(a.confidence * 100)}%
        </Badge>
        <span>
          {a.data_points} data points · {a.data_window_hours}h window
        </span>
        <span className="ml-auto uppercase tracking-wide">via {a.model_used}</span>
      </div>
    </div>
  );
}
