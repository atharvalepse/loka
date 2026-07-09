/** @type {import('tailwindcss').Config} */
//
// LOKA design tokens — every semantic color resolves to a CSS variable so the
// whole app flips between the dark "command center" theme and the light theme
// without touching component markup. Channels are space-separated RGB so Tailwind
// alpha modifiers (e.g. `bg-surface/60`, `text-ink/70`) keep working.
//
const withVar = (name) => `rgb(var(${name}) / <alpha-value>)`;

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  darkMode: ["selector", '[data-theme="dark"]'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Inter Variable"', "ui-sans-serif", "system-ui", "-apple-system", "sans-serif"],
        display: ['"Outfit Variable"', '"Inter Variable"', "ui-sans-serif", "sans-serif"],
      },
      colors: {
        // Structural surfaces
        canvas: withVar("--c-canvas"), // app background
        cream: withVar("--c-surface"), // legacy alias -> card surface
        surface: withVar("--c-surface"), // card / panel surface
        surface2: withVar("--c-surface-2"), // raised / nested surface
        sand: withVar("--c-surface-2"), // legacy alias -> nested surface
        beige: withVar("--c-surface-2"),
        line: withVar("--c-line"), // hairline borders
        // Text / ink
        ink: withVar("--c-ink"), // primary text
        coffee: withVar("--c-coffee"), // secondary text
        mocha: withVar("--c-mocha"), // muted text (labels/captions)
        clay: withVar("--c-clay"), // faint text / disabled
        // High-contrast button (inverts per theme)
        inverse: withVar("--c-inverse"),
        onInverse: withVar("--c-on-inverse"),
        // Always-dark contrast card
        night: withVar("--c-night"),
        // Brand accents
        pulse: withVar("--c-pulse"), // primary orange accent
        sun: withVar("--c-sun"), // secondary orange
        sunSoft: withVar("--c-sun-soft"),
        coral: withVar("--c-coral"), // alerts / negative
        leaf: withVar("--c-leaf"), // positive
      },
      borderRadius: {
        card: "22px",
        xl2: "18px",
      },
      boxShadow: {
        card: "var(--sh-card)",
        soft: "var(--sh-soft)",
        lift: "var(--sh-lift)",
        rail: "var(--sh-rail)",
        glow: "0 0 0 1px rgb(var(--c-pulse) / 0.35), 0 8px 30px rgb(var(--c-pulse) / 0.25)",
      },
      keyframes: {
        "fade-up": {
          "0%": { opacity: "0", transform: "translateY(12px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "scale-in": {
          "0%": { opacity: "0", transform: "scale(0.96)" },
          "100%": { opacity: "1", transform: "scale(1)" },
        },
        "slide-down": {
          "0%": { opacity: "0", transform: "translateY(-8px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        shimmer: { "100%": { transform: "translateX(100%)" } },
        "pulse-ring": {
          "0%": { transform: "scale(0.9)", opacity: "0.7" },
          "70%, 100%": { transform: "scale(1.8)", opacity: "0" },
        },
        float: {
          "0%, 100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-6px)" },
        },
      },
      animation: {
        "fade-up": "fade-up 0.55s cubic-bezier(0.16, 1, 0.3, 1) both",
        "scale-in": "scale-in 0.22s cubic-bezier(0.16, 1, 0.3, 1) both",
        "slide-down": "slide-down 0.2s cubic-bezier(0.16, 1, 0.3, 1) both",
        "pulse-ring": "pulse-ring 1.8s cubic-bezier(0.16, 1, 0.3, 1) infinite",
        float: "float 6s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};
