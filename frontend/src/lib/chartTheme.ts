import { useTheme } from "./ThemeContext";

// Theme-aware palette + axis/grid/tooltip styling for Recharts. Recharts paints
// SVG presentation attributes (not CSS vars), so we resolve concrete colors here
// from the active theme.
export function useChartTheme() {
  const { theme } = useTheme();
  const dark = theme === "dark";
  return {
    dark,
    axis: dark ? "#8E8F9A" : "#5C5C5C",
    grid: dark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.07)",
    track: dark ? "rgba(255,255,255,0.07)" : "#ECECEC",
    pos: dark ? "#40C87A" : "#2F9E5A",
    neg: dark ? "#FF5C50" : "#C10801",
    neu: dark ? "#6E6F78" : "#9A9A9A",
    accent: dark ? "#FF6A26" : "#E85002",
    accentSoft: dark ? "rgba(255,106,38,0.18)" : "rgba(232,80,2,0.12)",
    tooltip: {
      contentStyle: {
        background: dark ? "#16161A" : "#ffffff",
        border: `1px solid ${dark ? "#2A2B34" : "#E6E3DE"}`,
        borderRadius: 12,
        fontSize: 12,
        boxShadow: dark ? "0 10px 30px rgba(0,0,0,0.6)" : "0 10px 30px rgba(60,45,30,0.12)",
        color: dark ? "#F4F4F8" : "#0B0B0C",
      },
      labelStyle: { color: dark ? "#C5C6CE" : "#333333", fontWeight: 600 },
      itemStyle: { color: dark ? "#F4F4F8" : "#0B0B0C" },
    },
  };
}

export function scoreColor(s: number, dark: boolean): string {
  if (s >= 60) return dark ? "#40C87A" : "#2F9E5A";
  if (s >= 40) return dark ? "#FF6A26" : "#E85002";
  return dark ? "#FF5C50" : "#C10801";
}
