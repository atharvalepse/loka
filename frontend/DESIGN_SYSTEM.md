# LOKA — Design System

A warm, premium, data-forward system for the LOKA political-intelligence dashboard.
Implemented in `tailwind.config.js` (tokens) + `src/index.css` (roles & surfaces).

## Typography

**Font pairing** (self-hosted via `@fontsource-variable`):

- **Outfit** — geometric display face for hero titles, page titles, section headings, and big data figures. Gives confident, premium presence.
- **Inter** — workhorse for body, UI, labels, captions, and tabular data. Best-in-class readability + true tabular numerals.

### Type scale (semantic roles)

Apply via the `.t-*` utility classes. Each role bundles family + weight + size + line-height + tracking, so usage stays consistent. Display/page sizes are fluid via `clamp()`.

| Role | Class | Font | Size | Weight | Line-height | Tracking |
|---|---|---|---|---|---|---|
| Display / hero | `.t-display` | Outfit | clamp 2.1→3rem | 700 | 1.04 | -0.025em |
| Page title (H1) | `.t-h1` | Outfit | clamp 1.6→2.05rem | 700 | 1.10 | -0.02em |
| Section (H2) | `.t-h2` / `.section-title` | Outfit | clamp 1.15→1.3rem | 600 | 1.25 | -0.012em |
| Subhead (H3) | `.t-h3` | Outfit | 1rem | 600 | 1.35 | -0.008em |
| Lead / subtitle | `.t-subhead` | Inter | 0.9375rem | 500 | 1.45 | 0 |
| Body | `.t-body` | Inter | 0.9375rem | 400 | 1.62 | 0 |
| Body small | `.t-body-sm` | Inter | 0.8125rem | 400 | 1.55 | 0 |
| Label (eyebrow) | `.t-label` | Inter | 0.6875rem | 600 | 1.1 | 0.08em, UPPERCASE |
| Caption | `.t-caption` | Inter | 0.75rem | 400 | 1.4 | 0 |
| Data / KPI | `.t-data` | Outfit | (set per use) | 700 | 1 | -0.02em, tabular |

**Vertical rhythm:** page header `mb-7/8`; eyebrow→title `mb-2`; title→subtitle `mt-2`; section title→content `mb-4/5`; card grids `gap-4`, major sections `mt-5`. Section spacing tiers: 16 / 24 / 32.

## Color — Orange / Black / Gray brand

Primary accent is **Branding Orange #E85002**; primary/contrast is **black**; neutrals are grays on a clean off-white canvas. Sentiment keeps semantic **green/red** for clarity (accent orange ≠ sentiment).

| Token | Hex | Use |
|---|---|---|
| `canvas` | #F4F3F1 | Page background (off-white + soft orange/red blooms) |
| `card` (white) | #FFFFFF | Primary surface |
| `ink` | #0B0B0C | Primary text, dark UI, primary buttons, active nav |
| `coffee` | #333333 | Secondary text (Dark Gray) |
| `mocha` | #6B6B6B | Muted text — labels & captions only |
| `clay` | #A7A7A7 | Light gray |
| `line` | #E6E3DE | Hairline borders |
| `pulse` | **#E85002** | Branding Orange — primary accent, links, ring, KPI icons |
| `sun` | #F16001 | Secondary orange highlight (brand mark) |
| `coral` | #C10801 | Alerts / negative (gradient red) |
| `leaf` | #2F9E5A | Positive (semantic green) |
| `night` | #0A0A0A | Dark contrast cards (near-black) |

Branding gradient (hero/accents): `#000000 → #C10801 → #F16001 → #D9C3AB`.

## Surfaces, depth & motion

- `.card` / `.card-soft` — white, hairline border, layered soft shadow (`shadow-card` / `shadow-soft`).
- `.card-hover` — gentle lift (`hover:-translate-y-0.5`, `shadow-lift`).
- `.card-dark` — near-black with a subtle top sheen.
- Radii: cards `22px`, inner `18px`, pills `full`.
- Buttons: `.btn-dark` (primary, near-black pill), `.btn-ghost`.
- Motion: page fade-up on route change; `.stagger` entrance for grids; KPI count-up; all gated by `prefers-reduced-motion`.
- `.skeleton` shimmer for loading; thin warm scrollbars; visible focus rings; amber text selection.

## Charts

Subtle gridlines (`rgba(111,78,55,0.12)`), warm axis text (`#6F4E37`), palette = leaf (positive) / coral (negative) / pulse (accent) / mocha (neutral). Values always shown as text (not hover-only); tabular numerals for alignment.
