// Single source of truth for domain metadata — platforms, inbox tags,
// severities and emotions. Everything maps to theme tokens (Tailwind classes)
// so both themes render correctly; never hardcode hex in pages.

export interface Tone {
  /** chip / pill classes, e.g. "bg-coral/15 text-coral" */
  badge: string;
  /** plain text tint */
  text: string;
  /** solid dot / bar fill */
  dot: string;
}

const TONES = {
  positive: { badge: "bg-leaf/15 text-leaf", text: "text-leaf", dot: "bg-leaf" },
  negative: { badge: "bg-coral/15 text-coral", text: "text-coral", dot: "bg-coral" },
  accent: { badge: "bg-pulse/15 text-pulse", text: "text-pulse", dot: "bg-pulse" },
  warn: { badge: "bg-sun/20 text-sun", text: "text-sun", dot: "bg-sun" },
  neutral: { badge: "bg-surface2 text-coffee", text: "text-mocha", dot: "bg-mocha" },
  inverse: { badge: "bg-inverse text-onInverse", text: "text-ink", dot: "bg-inverse" },
} as const satisfies Record<string, Tone>;

export type ToneKey = keyof typeof TONES;
export const tone = (key: ToneKey): Tone => TONES[key];

// ── Sentiment ──────────────────────────────────────────────────────────────
export const SENTIMENT_TONE: Record<string, ToneKey> = {
  positive: "positive",
  negative: "negative",
  neutral: "neutral",
};
export const sentimentTone = (label: string | null | undefined): Tone =>
  TONES[SENTIMENT_TONE[label ?? "neutral"] ?? "neutral"];

// ── Listening sources / platforms ──────────────────────────────────────────
export const PLATFORM: Record<string, { label: string; dot: string }> = {
  ig: { label: "Instagram", dot: "bg-coral" },
  instagram: { label: "Instagram", dot: "bg-coral" },
  fb: { label: "Facebook", dot: "bg-[#4267B2]" },
  facebook: { label: "Facebook", dot: "bg-[#4267B2]" },
  x: { label: "X", dot: "bg-ink" },
  youtube: { label: "YouTube", dot: "bg-coral" },
  reddit: { label: "Reddit", dot: "bg-sun" },
  news: { label: "News", dot: "bg-coffee" },
  ground: { label: "Ground", dot: "bg-leaf" },
};
export const platformMeta = (p: string) => PLATFORM[p] ?? { label: p, dot: "bg-mocha" };

// ── Inbox tags ─────────────────────────────────────────────────────────────
export const INBOX_TAGS = ["complaint", "praise", "suggestion", "request", "media_inquiry"] as const;
export const TAG_TONE: Record<string, ToneKey> = {
  complaint: "negative",
  praise: "positive",
  suggestion: "accent",
  request: "neutral",
  media_inquiry: "inverse",
};
export const tagTone = (t: string): Tone => TONES[TAG_TONE[t] ?? "neutral"];
export const tagLabel = (t: string): string => t.replace(/_/g, " ");

// ── Crisis severity ────────────────────────────────────────────────────────
export const SEVERITY_TONE: Record<string, ToneKey> = {
  calm: "positive",
  watch: "warn",
  elevated: "accent",
  high: "negative",
  critical: "negative",
};
export const severityTone = (s: string): Tone => TONES[SEVERITY_TONE[s] ?? "neutral"];

// ── Narrative status / polarity ────────────────────────────────────────────
export const NARRATIVE_STATUS_TONE: Record<string, ToneKey> = {
  emerging: "accent",
  growing: "warn",
  steady: "neutral",
  fading: "neutral",
};
export const POLARITY_TONE: Record<string, ToneKey> = {
  positive: "positive",
  negative: "negative",
  mixed: "neutral",
};

// ── Emotions (rendered on the always-dark mood card) ───────────────────────
export const EMOTION_COLOR: Record<string, string> = {
  angry: "#FF5C50",
  frustrated: "#FF8A40",
  disappointed: "#8E8F9A",
  fearful: "#7A7CE0",
  hopeful: "#40C87A",
  happy: "#63D98F",
  proud: "#FF6A26",
};
export const emotionColor = (e: string): string => EMOTION_COLOR[e] ?? "#8E8F9A";

// ── War Room confidence ────────────────────────────────────────────────────
export const CONFIDENCE_TONE: Record<string, ToneKey> = {
  high: "positive",
  moderate: "accent",
  low: "negative",
};
export const confidenceTone = (label: string): Tone => TONES[CONFIDENCE_TONE[label] ?? "neutral"];
