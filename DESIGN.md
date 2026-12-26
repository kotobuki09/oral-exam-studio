# Manga Editorial

Canonical stylesheet: `app/styles.css`. All four pages load it directly. `app/shell.css` is a generated compatibility alias. Regenerate it with `node tools/page-css.mjs`. Use `node tools/page-css.mjs --check` in CI.

## Visual direction

Keep the Vietnamese exam controls and existing dashboard layout. Use black ink, vermilion, halftone paper and angled comic panels. The landing page uses manga.webp. The dashboard uses panels.webp with the student and hedgehog across the top, the school in the sidebar and the draw illustration on the exam screen. Keep projected question text on opaque paper.

## Base palette before screen overrides

Theme is controlled by `html[data-theme="light"]` and `html[data-theme="dark"]`.

| Token | Light | Dark |
| --- | --- | --- |
| `--paper` | `#F6F1E7` | `#181C1A` |
| `--paper-raised` | `#FFFDF8` | `#202522` |
| `--paper-sunken` | `#EDE5D6` | `#121614` |
| `--ink` | `#222A27` | `#F1EBDD` |
| `--ink-soft` | `#4F5A55` | `#C4C0B4` |
| `--ink-faint` | `#5C6660` | `#A6A99F` |
| `--line` | `#D8CDBA` | `#38403A` |
| `--line-strong` | `#B7A990` | `#556057` |
| `--vermilion` | `#B5452F` | `#E78367` |
| `--vermilion-strong` | `#933722` | `#F09A80` |
| `--vermilion-soft` | `#F2DCD2` | `#432A23` |
| `--moss` | `#4F6753` | `#A9BE9D` |
| `--moss-soft` | `#DFE6D8` | `#2B372A` |
| `--gold` | `#8A6A2F` | `#D4B678` |
| `--gold-soft` | `#F0E3C4` | `#3A3222` |
| `--sky` | `#3F6470` | `#93BBC2` |
| `--sky-soft` | `#DCE8E8` | `#23363A` |
| `--danger` | `#A33A32` | `#F09A92` |
| `--danger-soft` | `#F4DAD6` | `#432724` |
| `--focus` | `#1C6470` | `#9BD4DB` |

`--on-ink` and `--on-accent` provide the matching foreground for ink and accent surfaces. `--focus-ring` derives from `--focus`.

## Typography

`--font-sans` uses locally bundled Be Vietnam Pro, then Segoe UI and system UI. `--font-mono` uses locally bundled IBM Plex Mono, then Cascadia Mono and Consolas. Fonts use `font-display: swap` and include Vietnamese subsets.

Type scale: `--text-xs` .75rem, `--text-sm` .8125rem, `--text-base` .9375rem, `--text-md` 1rem, `--text-lg` 1.125rem, `--text-xl` 1.375rem. Use these tokens for new rules. Keep classroom body text at least `--text-base`. Compact labels use at least .7rem so functional text stays above 11px at the default root size.

Spacing scale: `--space-1` through `--space-8` map to .25rem, .5rem, .75rem, 1rem, 1.5rem, 2rem, 3rem, and 4rem. Radii are `--radius-sm` 4px, `--radius-md` 8px, `--radius-lg` 12px, and `--radius-pill` 999px. Surfaces use a 1px `--line` border. `--shadow-soft` is subtle and reserved for floating controls.

## Component rules

- Pages share `.pagehead` / `.m-pagehead`, `.m-panel` / `.m-paper`, buttons, fields, tags, notes, tables, progress bars, dialogs, and toasts.
- Studio uses `.masthead`, `.topbar`, `.sidebar`, and `.main`. `.main` owns horizontal padding. Use `.v12-*`, `.v8-*`, `.v6-*`, `.v4-*`, and `.v3-*` selectors to preserve current markup.
- Group related content in a panel. Do not wrap every label or value in another card. Prefer rules, spacing, and type hierarchy.
- Use `--vermilion-strong` for text on tinted paper. Reserve `--vermilion` for controls and non-text accents.
- Tables stay inside `.tablewrap` for horizontal scrolling. Keep row actions compact and labels explicit.
- Primary actions use vermilion. Success uses moss. Warning uses gold. Information uses sky. Danger is reserved for destructive actions and errors.
- Roulette keeps the reel and question area dominant. `.rq-library` and `.rq-history` are secondary.
- Projector uses `.proj-body`, `.proj-screen`, `.proj-question`, and `.proj-v4-question`. Question content must remain readable at classroom distance.
- Dialogs use `.modalhead`, `.modalbody`, and `.modalfoot`. Keep the visible close action in the header.

## Artwork

### Cover assets

The landing page must not stretch the print sheet: every cover asset is a standalone file cut from
`assets/manga.webp` at native size, plus a sharpened 1.5x `-hd` companion chosen by `srcset` for
high-density screens. `assets/wordmark-brush.svg` is the brush wordmark traced from the sheet, and
`app/wordmark.js` inlines it so CSS can colour it per theme (an `<img>` cannot inherit colour).

Regenerate all of them with Pillow, NumPy, SciPy and matplotlib installed:

```
python tools/cover-art/trace-wordmark.py     # assets/wordmark-brush.svg + app/wordmark.js
python tools/cover-art/build-cover-assets.py # assets/cover-*.webp and their -hd files
```

Sheet regions, in pixels of the 1587 × 991 print sheet:

| Asset | Sheet box | Notes |
| --- | --- | --- |
| `cover-hero.webp` | (600, 74) – (1587, 728) | The comic panel. Left of the tilted border is transparent; the mockup's sun, title and the "am"/"ên" leftovers are removed. The raised hand is kept as line art on transparency. |
| `cover-bank.webp` | (322, 748) – (700, 924) | Books and desk; the baked "01" numeral is erased. |
| `cover-exam.webp` | (788, 746) – (1136, 924) | Classroom window; the baked "02" numeral is erased. |
| `cover-grades.webp` | (1234, 738) – (1562, 929) | Grade clipboard; the baked "03" numeral and the beige clouds are removed. |

Never scale these files above their pixel size at 1x; the hero block is capped at 61.6875rem (987 px).


The empty Studio overview uses this hook.

```html
<figure class="komorebi-art">
  <img src="assets/komorebi-countryside.webp" alt="Một ngôi lớp giữa ruộng bậc thang và một linh vật nhỏ đội lá." width="1536" height="864">
  <figcaption>Một không gian yên tĩnh để bắt đầu buổi học.</figcaption>
</figure>
```

Styles target `.komorebi-art`, `.komorebi-art > img`, and `.komorebi-art > figcaption`. No helper class is required. Use forest.webp as a two-by-two sprite for writing, teaching, drawing and greeting. Use local Lora for headings. Do not reference the PNG.

## Accessibility and output modes

- Every control receives a visible `:focus-visible` outline with `--focus`.
- Form labels remain visible. Icon-only controls keep an accessible name in markup.
- Information is not conveyed by color alone. Status text and semantic markup remain present.
- `[hidden]` and `.is-hidden` remain authoritative. Decorative effects use `display: none !important`.
- `prefers-reduced-motion: reduce` suppresses reel and transition motion.
- `forced-colors: active` uses system Canvas, ButtonText, Highlight, and GrayText colors.
- Print removes navigation, shadows, and fixed heights. Tables repeat headers and rows avoid page breaks.

## Layout boundaries

Responsive breakpoints are 80rem, 68rem, 64rem, and 42rem. At 64rem the Studio sidebar becomes a compact drawer. Grid children use `minmax(0, 1fr)` or `min-width: 0` so long Vietnamese text and tables cannot widen the page. Roulette reels use `--reel-h` and Projector reels use `--reel-h-projector`.

Keep CSS in this order: tokens, base elements, shared components, Studio pages, Roulette, Projector, overlays, responsive rules, reduced motion, forced colors, and print.
