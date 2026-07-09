import { Check, Copy, MessageSquare, Send, Sparkles } from "lucide-react";
import { useState } from "react";
import { Modal } from "../../components/ui";
import { generateReply, type InboxItem, type ReplyResult } from "../../lib/api";
import { useToast } from "../../lib/toast";

const TONES = ["friendly", "formal", "empathetic", "youth", "local_language"];

/** AI reply composer for a citizen message. */
export function ReplyModal({
  item,
  politicianId,
  onClose,
}: {
  item: InboxItem;
  politicianId: number;
  onClose: () => void;
}) {
  const toast = useToast();
  const [tone, setTone] = useState("friendly");
  const [reply, setReply] = useState<ReplyResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function draft() {
    setBusy(true);
    setSent(false);
    setError(null);
    try {
      setReply(await generateReply(politicianId, { mention_id: item.mention_id, tone }));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title="Reply to citizen"
      icon={<MessageSquare size={18} className="text-pulse" />}
      onClose={onClose}
    >
      <p className="mb-4 rounded-xl bg-surface2/60 p-3 text-sm italic text-coffee/80">
        “{item.text}”
      </p>

      <div className="mb-3">
        <div className="t-label mb-1.5">Tone</div>
        <div className="flex flex-wrap gap-2">
          {TONES.map((t) => (
            <button
              key={t}
              onClick={() => setTone(t)}
              aria-pressed={tone === t}
              className={`rounded-full border px-3 py-1 text-xs capitalize transition ${
                tone === t
                  ? "border-transparent bg-inverse text-onInverse"
                  : "border-line bg-surface text-coffee hover:text-ink"
              }`}
            >
              {t.replace("_", " ")}
            </button>
          ))}
        </div>
      </div>

      <button onClick={draft} disabled={busy} className="btn-dark mb-3 disabled:opacity-40">
        <Sparkles size={14} />
        {busy ? "Drafting…" : reply ? "Regenerate" : "Draft with AI"}
      </button>

      {error && (
        <p role="alert" className="mb-3 rounded-xl bg-coral/10 p-3 t-body-sm text-coral">
          Could not draft a reply: {error}
        </p>
      )}

      {reply && (
        <div className="space-y-2">
          <label className="sr-only" htmlFor="reply-text">
            Drafted reply
          </label>
          <textarea
            id="reply-text"
            value={reply.reply}
            onChange={(e) => setReply({ ...reply, reply: e.target.value })}
            className="h-40 w-full rounded-xl border border-line bg-surface2/50 p-3 text-sm text-ink outline-none transition focus:border-pulse/40"
          />
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                navigator.clipboard?.writeText(reply.reply);
                toast.push("Reply copied to clipboard", "success");
              }}
              className="btn-ghost"
            >
              <Copy size={14} /> Copy
            </button>
            <button
              onClick={() => {
                setSent(true);
                toast.push("Reply marked as sent", "success");
              }}
              disabled={sent}
              className="inline-flex items-center gap-1.5 rounded-full bg-leaf px-4 py-2 text-sm font-semibold text-white transition disabled:opacity-70"
            >
              {sent ? <Check size={14} /> : <Send size={14} />} {sent ? "Sent" : "Send"}
            </button>
            <span className="t-label ml-auto">via {reply.model_used}</span>
          </div>
        </div>
      )}
    </Modal>
  );
}
