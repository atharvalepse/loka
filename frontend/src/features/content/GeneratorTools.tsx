import { Copy, Sparkles } from "lucide-react";
import { useState } from "react";
import { simulateTownhall, writeSpeech, type Generated } from "../../lib/api";
import { useToast } from "../../lib/toast";

function GeneratedView({ g }: { g: Generated }) {
  const toast = useToast();
  return (
    <div className="card p-5">
      <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-ink">
        {g.content}
      </pre>
      <div className="mt-3 flex items-center gap-2 border-t border-line pt-3 t-caption">
        {g.grounded_on.length > 0 && <span>grounded on: {g.grounded_on.join(", ")}</span>}
        <button
          onClick={() => {
            navigator.clipboard?.writeText(g.content);
            toast.push("Copied to clipboard", "success");
          }}
          className="btn-ghost ml-auto !px-3 !py-1 text-xs"
        >
          <Copy size={12} /> Copy
        </button>
        <span className="uppercase tracking-wide">via {g.model_used}</span>
      </div>
    </div>
  );
}

/** One-click LLM generation with busy state + error surfacing. */
export function Generator({ label, run }: { label: string; run: () => Promise<Generated> }) {
  const toast = useToast();
  const [out, setOut] = useState<Generated | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div className="space-y-3">
      <button
        onClick={async () => {
          setBusy(true);
          try {
            setOut(await run());
          } catch (e) {
            toast.push(`Generation failed: ${e instanceof Error ? e.message : e}`, "error");
          } finally {
            setBusy(false);
          }
        }}
        disabled={busy}
        className="btn-accent disabled:opacity-40"
      >
        <Sparkles size={15} />
        {busy ? "Generating…" : label}
      </button>
      {out && <GeneratedView g={out} />}
    </div>
  );
}

export function SpeechTool({ id }: { id: number }) {
  const [topic, setTopic] = useState("");
  const [occasion, setOccasion] = useState("public rally");
  const [tone, setTone] = useState("inspirational");
  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-3">
        <input
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder="Topic (e.g. water)"
          aria-label="Speech topic"
          className="input !rounded-xl"
        />
        <input
          value={occasion}
          onChange={(e) => setOccasion(e.target.value)}
          placeholder="Occasion"
          aria-label="Occasion"
          className="input !rounded-xl"
        />
        <select
          value={tone}
          onChange={(e) => setTone(e.target.value)}
          aria-label="Tone"
          className="input !rounded-xl"
        >
          {["inspirational", "formal", "energetic", "empathetic"].map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </div>
      <Generator
        label="Write speech"
        run={() => writeSpeech(id, topic || "local development", occasion, tone)}
      />
    </div>
  );
}

export function TownhallTool({ id }: { id: number }) {
  const [statement, setStatement] = useState("");
  return (
    <div className="space-y-3">
      <textarea
        value={statement}
        onChange={(e) => setStatement(e.target.value)}
        placeholder="A statement you're planning to make…"
        aria-label="Statement to simulate"
        className="input h-24 w-full !rounded-xl"
      />
      <Generator
        label="Simulate town hall"
        run={() => simulateTownhall(id, statement || "We will fix all roads in 90 days")}
      />
    </div>
  );
}
