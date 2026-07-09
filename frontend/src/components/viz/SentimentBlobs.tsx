// Glowing overlapping blobs sized by value (inspired by the "Workout Results"
// card). Centers are spaced so each value label sits in its own clear zone.

export interface Blob {
  label: string;
  value: number;
  color: string; // base hex
}

const W = 420;
const H = 240;

// Light vs dark fill → pick legible label color.
function isLight(hex: string): boolean {
  const n = parseInt(hex.replace("#", ""), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 > 0.62;
}

// Deliberate, well-separated anchors (largest → smallest).
const ANCHORS = [
  { x: 0.5, y: 0.52 },
  { x: 0.74, y: 0.36 },
  { x: 0.28, y: 0.4 },
];

export function SentimentBlobs({ blobs }: { blobs: Blob[] }) {
  const ordered = [...blobs].sort((a, b) => b.value - a.value);
  const max = Math.max(1, ...ordered.map((b) => b.value));
  const rFor = (v: number) => 34 + Math.sqrt(v / max) * 44; // 34..78 px

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-full w-full">
      <defs>
        {ordered.map((b, i) => (
          <radialGradient key={i} id={`sb-${i}`} cx="42%" cy="38%" r="70%">
            <stop offset="0%" stopColor={b.color} stopOpacity="1" />
            <stop offset="72%" stopColor={b.color} stopOpacity="0.92" />
            <stop offset="100%" stopColor={b.color} stopOpacity="0.55" />
          </radialGradient>
        ))}
        <filter id="sb-glow" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="9" />
        </filter>
      </defs>

      {/* soft glow underlay */}
      <g filter="url(#sb-glow)" opacity="0.4">
        {ordered.map((b, i) => {
          const a = ANCHORS[i] ?? ANCHORS[ANCHORS.length - 1];
          return <circle key={i} cx={a.x * W} cy={a.y * H} r={rFor(b.value) * 1.05} fill={b.color} />;
        })}
      </g>

      {/* crisp blobs (largest first so smaller sit on top) + labels */}
      {ordered.map((b, i) => {
        const a = ANCHORS[i] ?? ANCHORS[ANCHORS.length - 1];
        const cx = a.x * W;
        const cy = a.y * H;
        const r = rFor(b.value);
        const dark = !isLight(b.color);
        return (
          <g key={i}>
            <circle cx={cx} cy={cy} r={r} fill={`url(#sb-${i})`} />
            <text
              x={cx}
              y={cy - 1}
              textAnchor="middle"
              className={`text-[22px] font-extrabold ${dark ? "fill-white" : "fill-ink"}`}
            >
              {b.value}
            </text>
            <text
              x={cx}
              y={cy + 16}
              textAnchor="middle"
              className={`text-[11px] font-medium ${dark ? "fill-white/85" : "fill-ink/75"}`}
            >
              {b.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
