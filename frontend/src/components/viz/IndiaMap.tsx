import { geoMercator, geoPath, type GeoPermissibleObjects } from "d3-geo";
import { useEffect, useMemo, useState } from "react";
import { useTheme } from "../../lib/ThemeContext";

export interface MapCity {
  city: string;
  lat: number;
  lon: number;
  mentions: number;
  negative: number;
  avg_sentiment: number; // -1..1
}

interface GeoJson {
  type: string;
  features: GeoPermissibleObjects[];
}

const W = 460;
const H = 500;

function tone(negRatio: number): string {
  if (negRatio >= 0.5) return "#C10801";
  if (negRatio >= 0.25) return "#E8862E";
  return "#2F9E5A";
}

function sentimentLabel(s: number): string {
  if (s > 0.15) return "Positive";
  if (s < -0.15) return "Negative";
  return "Neutral";
}

export function IndiaMap({ cities }: { cities: MapCity[] }) {
  const { theme } = useTheme();
  const dark = theme === "dark";
  const land = dark ? "#1C1D24" : "#F3ECE1";
  const landStroke = dark ? "#33343F" : "#D9C9B2";
  const labelFill = dark ? "#F4F4F8" : "#272320";
  const [geo, setGeo] = useState<GeoJson | null>(null);
  const [hover, setHover] = useState<MapCity | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/india-states.json")
      .then((r) => r.json())
      .then((g: GeoJson) => alive && setGeo(g))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  // Build a real geographic projection fitted to India's boundary.
  const { paths, project } = useMemo(() => {
    if (!geo) return { paths: [] as string[], project: null as ((c: MapCity) => [number, number]) | null };
    const projection = geoMercator().fitSize([W, H], geo as unknown as GeoPermissibleObjects);
    const path = geoPath(projection);
    const ps = geo.features.map((f) => path(f) ?? "");
    const proj = (c: MapCity): [number, number] => projection([c.lon, c.lat]) ?? [0, 0];
    return { paths: ps, project: proj };
  }, [geo]);

  const max = Math.max(1, ...cities.map((c) => c.mentions));

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-[500px] w-full select-none">
        {/* Real state boundaries */}
        <g>
          {paths.map((d, i) => (
            <path
              key={i}
              d={d}
              fill={land}
              stroke={landStroke}
              strokeWidth={0.6}
              strokeLinejoin="round"
            />
          ))}
        </g>
        {/* City sentiment bubbles, placed by real lat/lon */}
        {project &&
          cities.map((c) => {
            const [x, y] = project(c);
            const negRatio = c.mentions ? c.negative / c.mentions : 0;
            const active = hover?.city === c.city;
            const r = (5 + (c.mentions / max) * 22) * (active ? 1.25 : 1);
            const col = tone(negRatio);
            return (
              <g
                key={c.city}
                onMouseEnter={() => setHover(c)}
                onMouseLeave={() => setHover(null)}
                style={{ cursor: "pointer" }}
              >
                <circle
                  cx={x}
                  cy={y}
                  r={r}
                  fill={col}
                  fillOpacity={active ? 0.7 : 0.45}
                  stroke={col}
                  strokeWidth={active ? 2 : 1}
                  style={{ transition: "all 0.15s ease" }}
                />
                {active && (
                  <text x={x} y={y - r - 4} fontSize={11} textAnchor="middle" fill={labelFill}>
                    {c.city}
                  </text>
                )}
              </g>
            );
          })}
        {!geo && (
          <text x={W / 2} y={H / 2} textAnchor="middle" fill="#9A9A9A" fontSize={12}>
            Loading map…
          </text>
        )}
      </svg>

      {/* Hover detail panel */}
      <div className="card-soft absolute left-2 top-2 w-44 p-3 text-xs">
        {hover ? (
          <>
            <div className="text-sm font-bold text-ink">{hover.city}</div>
            <div className="mt-1 text-coffee/80">{hover.mentions} mentions tracked</div>
            <div className="text-coffee/80">{hover.negative} negative</div>
            <div className="mt-1 flex items-center gap-2">
              <span
                className="font-medium"
                style={{ color: tone(hover.mentions ? hover.negative / hover.mentions : 0) }}
              >
                {sentimentLabel(hover.avg_sentiment)}
              </span>
              <span className="text-mocha">({hover.avg_sentiment.toFixed(2)})</span>
            </div>
          </>
        ) : (
          <span className="text-mocha">Hover a city bubble</span>
        )}
      </div>
    </div>
  );
}
