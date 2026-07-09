// Emotion wheel — faithful to the reference: each emotion is a grey container
// wedge holding a lighter petal whose SIZE encodes the value (all petals share
// the same light fill). Number + label sit at a fixed outer position.

interface Pt {
  x: number;
  y: number;
}
const sub = (a: Pt, b: Pt): Pt => ({ x: a.x - b.x, y: a.y - b.y });
const add = (a: Pt, b: Pt): Pt => ({ x: a.x + b.x, y: a.y + b.y });
const mul = (a: Pt, s: number): Pt => ({ x: a.x * s, y: a.y * s });
const unit = (ang: number): Pt => ({ x: Math.cos(ang), y: Math.sin(ang) });
const normalize = (a: Pt): Pt => {
  const len = Math.hypot(a.x, a.y) || 1;
  return { x: a.x / len, y: a.y / len };
};

// Rounded triangle through three points with corner radius r.
function roundedTri(p0: Pt, p1: Pt, p2: Pt, r: number): string {
  const pts = [p0, p1, p2];
  const enter = (i: number) => add(pts[i], mul(normalize(sub(pts[(i + 2) % 3], pts[i])), r));
  const exit = (i: number) => add(pts[i], mul(normalize(sub(pts[(i + 1) % 3], pts[i])), r));
  let d = `M ${enter(0).x.toFixed(2)} ${enter(0).y.toFixed(2)} `;
  for (let i = 0; i < 3; i++) {
    const ex = exit(i);
    d += `Q ${pts[i].x.toFixed(2)} ${pts[i].y.toFixed(2)} ${ex.x.toFixed(2)} ${ex.y.toFixed(2)} `;
    const en = enter((i + 1) % 3);
    d += `L ${en.x.toFixed(2)} ${en.y.toFixed(2)} `;
  }
  return d + "Z";
}

export interface WheelDatum {
  label: string;
  value: number;
}

export function EmotionWheel({ data, size = 380 }: { data: WheelDatum[]; size?: number }) {
  const cx = size / 2;
  const cy = size / 2;
  const ri = size * 0.115; // inner radius (petal tips near center)
  const ro = size * 0.45; // outer radius (container reach)
  const n = data.length;
  const max = Math.max(1, ...data.map((d) => d.value));
  const half = (Math.PI / n) * 0.9; // half-angle of each wedge

  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="h-full w-full">
      <defs>
        {/* Global vertical shading: containers lighter at the top, darker below. */}
        <linearGradient id="ew-container" x1="0" y1="0" x2="0" y2={size} gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#8d877f" />
          <stop offset="55%" stopColor="#6b665f" />
          <stop offset="100%" stopColor="#4c4843" />
        </linearGradient>
        <linearGradient id="ew-petal" x1="0" y1="0" x2="0" y2={size} gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f4f0f6" />
          <stop offset="100%" stopColor="#e6e0ec" />
        </linearGradient>
      </defs>

      {data.map((d, i) => {
        const angle = -Math.PI / 2 + (i + 0.5) * ((2 * Math.PI) / n);
        const dir = unit(angle);
        const dL = unit(angle - half);
        const dR = unit(angle + half);

        // Container wedge (full size).
        const cTip = add({ x: cx, y: cy }, mul(dir, ri));
        const cL = add({ x: cx, y: cy }, mul(dL, ro));
        const cR = add({ x: cx, y: cy }, mul(dR, ro));

        // Inner petal — scaled by value (size encodes the number).
        const s = 0.16 + 0.84 * (d.value / max);
        const rp = ri + (ro - ri) * s;
        const ph = half * (0.5 + 0.5 * s);
        const pTip = add({ x: cx, y: cy }, mul(dir, ri));
        const pL = add({ x: cx, y: cy }, mul(unit(angle - ph), rp));
        const pR = add({ x: cx, y: cy }, mul(unit(angle + ph), rp));

        // Number + label at a fixed outer position.
        const tx = cx + dir.x * ro * 0.64;
        const ty = cy + dir.y * ro * 0.64;

        return (
          <g key={d.label}>
            <path d={roundedTri(cTip, cL, cR, 18)} fill="url(#ew-container)" />
            <path
              d={roundedTri(pTip, pL, pR, 13)}
              fill="url(#ew-petal)"
              stroke="rgba(255,255,255,0.55)"
              strokeWidth={1}
            />
            <text
              x={tx}
              y={ty}
              textAnchor="middle"
              className="fill-[#2c2722] text-[20px] font-extrabold"
            >
              {d.value}
            </text>
            <text
              x={tx}
              y={ty + size * 0.05}
              textAnchor="middle"
              className="fill-[#2c2722]/80 text-[11px] font-medium capitalize"
            >
              {d.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
