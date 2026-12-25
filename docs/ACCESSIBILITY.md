# Accessibility

**Target:** WCAG 2.2 Level AA for the Instructor Studio (`index.html` / `studio.html`), One-Screen Roulette (`roulette.html`), and the Student Projector (`projector.html`), in both light and dark themes. The interface language is Vietnamese (`<html lang="vi">`), with English used only in metadata labels and illustrative content. The Japanese editorial × manga/anime identity is carried purely by visual language (dotted washi paper, heavy ink frames, hard print shadows, vermilion hanko seals, chapter ribbons, vertical tags, omikuji cards) — no Japanese glyphs are rendered in the UI.

This document records what the accessibility-hardening slice changed, how to verify it, and what remains open. It is intentionally honest about what could and could not be verified in the development environment.

## What this slice changed

Scope of this slice: CSS (`app/styles.css` and its generated `app/shell.css`), `manifest.webmanifest`, documentation, and the README. No HTML, JavaScript, server, service worker, test, or build changes were made here.

### CSS accessibility layer (appended to `app/styles.css`, regenerated into `app/shell.css`)

The additions are an override layer at the end of the stylesheet so they win the legacy cascade without rewriting existing layout. Colors resolve from existing theme tokens (`--x-focus`, which tracks `--sa-primary`: `#171717` on white in light mode, `#fafafa` on `#0a0a0a` in dark mode); no hardcoded conflicting colors were introduced.

1. **Skip link.** `.skip-link:focus` and `.skip-link:focus-visible` reveal the link (`transform:none`), add the shared 2px focus ring and underline so the first tab stop is visible and usable in both themes.
2. **Keyboard focus rings.** Links, buttons, `[role="button"]`, `[role="tab"]`, `[role="menuitem"]`, `summary`, and `[tabindex]` get `2px solid var(--x-focus)` with `2px` offset. Inputs, selects, and textareas get the same ring plus a matching border color. This overrides the later studio rule that used `--sa-border-strong` (`#d4d4d4` in light mode, ~1.5:1 against white) for form controls.
3. **Command palette.** `.v12-cmd-search:focus-within` gets a visible ring; `#cmd-search` itself suppresses `outline` in the base styles, so the wrapper carries the keyboard focus indicator (the soft `box-shadow` alone was too faint). The selected result keeps its existing `aria-selected`/selected styling in JS.
4. **Dialogs.** `dialog:focus-visible` gets an inset ring (`outline-offset:-3px`) so the focus location stays visible when the dialog element holds focus before the first control is reached; controls inside the dialog keep the standard `2px` offset. Native `<dialog>` provides the modal focus trap and `Esc` behavior, and `closedby="any"` is used declaratively with a JS fallback.
5. **Touch targets (coarse pointers).** Under `@media (pointer:coarse)`: checkbox/radio controls become `24px` (WCAG 2.2 SC 2.5.8 minimum), and row/toggle actions (`summary`, `[role="tab"]`, `[role="menuitem"]`, `.rq-row`, and the sort/group/score/mode buttons) get `44px` minimum block size, restoring the UHUI 2 touch target intent that later `button.small` / `button.ghost` `min-height` rules (`30px`/`32px`/`38px`) had overridden. Desktop density is unchanged because the block is scoped to coarse pointers.
6. **Reduced motion.** The existing global `prefers-reduced-motion` kill switch covers elements but not the top-layer `dialog::backdrop`; the new block removes backdrop and skip-link transitions explicitly. Existing Roulette/Projector instant-result and draw-sequencer behavior is unchanged.
7. **Higher contrast.** Under `prefers-contrast:more`, focused controls use a `3px` focus ring instead of `2px`.
8. **Forced colors.** Under `forced-colors:active` (Windows High Contrast), the skip link uses `Canvas`/`CanvasText` with a `Highlight` ring, the command search wrapper and all focus rings use `Highlight`, dialogs get a `CanvasText` border, and checkbox/radio use `accent-color:Highlight`. This complements the existing forced-colors remap of studio and projector controls.

No exact duplicate top-level rules (same selector prelude and declaration body) were found among the 2,726 top-level rules in `app/styles.css`; repeated declaration bodies under different selectors are normal cascade, not redundant rules. Nothing was removed from existing rules. Both stylesheets were verified for balanced braces, comments, strings, parentheses, and brackets.

### Documentation and manifest

- `manifest.webmanifest` now declares `lang: "vi"`, `dir: "ltr"`, a localized description, and icons that actually exist (`icon.svg`, `assets/apple-touch-icon.png` 180×180), replacing references to missing `app-icon-192.png`/`app-icon-512.png`. It adds install shortcuts to existing routes (Phòng thi, Ngân hàng câu hỏi, Quay câu hỏi, Màn chiếu sinh viên). No maskable icon is declared because no full-bleed maskable asset exists yet.
- This document, the operator runbook, and the operations/decisions docs were added, and the README/docs were corrected to describe the final architecture.

### Known generator constraint (for future CSS work)

`tools/page-css.mjs` builds `app/shell.css` for Roulette/Projector by scanning selectors against tokens found in those pages. It folds a leading comment into the next rule's prelude, so a comment immediately before a type or `@media` rule causes that rule to be dropped from the generated shell. The appended layer avoids comment-preceded rules (its only header comment is anchored to a `.skip-link` rule) and was verified to survive generation. If you add rules to this layer, keep that pattern or fix the generator separately.

## Verification checklist

No real browser automation or screen-reader testing was available in this environment. The checklists below are the required manual/automated verification before claiming WCAG 2.2 AA conformance.

### Automated checks (run in CI / locally)

- [ ] `npm test` — domain, security, and integration tests (including the existing CSS contract assertions for `prefers-reduced-motion`, `prefers-contrast: more`, `forced-colors` projector toggle, coarse-pointer 44px targets, and dark-mode tokens).
- [ ] `node tools/page-css.mjs --check` — generated `app/shell.css` is in sync with `app/styles.css`.
- [ ] `npm run build` and `npm run lint` — production build and public-tree safety audit succeed.
- [ ] Add (future) automated accessibility checks such as axe-core or Lighthouse in CI against a served build — **not yet present**; see gaps.
- [ ] Brace/syntax sanity check of `app/styles.css` and `app/shell.css` (balanced braces/comments/strings; valid UTF-8).

### Manual checks (required before a release; run against the built app over `http://localhost:3000`)

**Keyboard only (no mouse)**

- [ ] First `Tab` reveals and focuses the skip link on Studio, Roulette, and Projector; `Enter` moves focus to `<main id="content" tabindex="-1">` on Studio/Roulette and to `<section id="screen" tabindex="-1">` on Projector, then scrolls to it.
- [ ] Focus ring is clearly visible on every link, button, input, select, textarea, summary, tab, menu item, and custom `[tabindex]` control in **both light and dark themes**, including on tinted/dark surfaces.
- [ ] Tab order follows visual order; no keyboard trap except inside an open modal `<dialog>`; `Esc` closes dialogs and returns focus to the invoking control.
- [ ] Command palette (`Ctrl+K` / `⌘+K`): the search wrapper shows a visible focus ring; `↑`/`↓` select results, `Enter` activates, `Esc` closes and restores focus.
- [ ] Roulette draw (`Space`), search (`/`), cinema mode (`F`), timer (`T`); Projector skip draw (`Space`) and auto-read toggle (`A`). Confirm shortcuts do not fire while typing in inputs where they should not.
- [ ] All actions (draw, reveal Q2, score, finalize, import, export, restore) are operable without a pointer.

**Screen reader** (e.g. NVDA on Windows, VoiceOver on macOS/iOS; browser speech is separate from screen reader)

- [ ] Page has one `<h1>` and sensible heading order per view; landmarks (`main`, `nav`, `aside`) are announced.
- [ ] The dialog is announced with its title (`aria-labelledby="dialog-title"`), modal semantics, and error/alert text.
- [ ] Live regions (`role="status"`/`role="alert"`, `aria-live="polite"`) announce draw results and toasts without flooding verbose content. Note the whole question card and projector overlay are live regions — check for verbosity.
- [ ] Sortable table headers announce `aria-sort`; selected quick-score buttons announce `aria-pressed`; quiz group controls are grouped with labels.
- [ ] Theme/sound/auto-read toggles announce pressed state and an accessible name.
- [ ] Projector announcements are usable for a second-screen audience without leaking instructor answers.

**200% zoom and reflow**

- [ ] Browser zoom 200% at 1280×1024 and at 320 CSS px width: no horizontal page scrolling for Studio, Roulette, or Projector; text is not clipped.
- [ ] Sticky/shrinking top bars (`scroll-state` container) do not obscure focused controls; content remains reachable.
- [ ] Dialogs and command palette fit at 200% zoom/reflow and remain scrollable.

**Reduced motion**

- [ ] With `prefers-reduced-motion: reduce` (OS setting or devtools emulation): no draw/reel/backdrop animations play; dialog opens without fade/slide; Roulette lands instantly; draw sequencer reveals without motion; no autoplay sound.
- [ ] With motion allowed: animations still respect `Space`/`Esc` skip and do not block grading.

**Forced colors / high contrast**

- [ ] Windows High Contrast (`forced-colors: active`): focus rings use `Highlight`, skip link remains visible, dialog has a border, checkboxes/radios and projector toggle remain distinguishable, and no text disappears against the system background.

**Contrast**

- [ ] Text and text-in-images meet 4.5:1 (or 4.5:1 large) in both themes. Verify with a contrast tool, especially `--sa-muted-fg`/`--sa-subtle-fg` metadata, disabled controls, and badges on tinted backgrounds.
- [ ] UI components and focus indicators meet 3:1 against adjacent colors: focus ring `#171717` on `#ffffff` (light) and `#fafafa` on `#0a0a0a` (dark); borders of inputs, checkboxes, and score pills.
- [ ] Projector question text and instructor-only panels have strong contrast in both themes, and answer text is never shown during projection.

**Forms, targets, error handling**

- [ ] Every input/select has a programmatic label (`label for`, `aria-label`, or the `field()` wrapper); required fields and validation errors identify the field and are announced (`aria-invalid`, `aria-describedby`, alert).
- [ ] Coarse pointer / touch device: checkboxes/radios and row/toggle actions meet 24px/44px targets; no overlapping targets in the sidebar, gradebook, and Roulette header.
- [ ] Status messages (toast, save confirmations, import results) are announced without moving focus unexpectedly.
- [ ] The interface remains usable at 400% text-only zoom / increased system font sizes; check `.v12-kbd-hint` and dense tables.

**Speech**

- [ ] Browser speech is the default and starts only when enabled (projector auto-read defaults OFF; toggle announces state). Voices vary by OS/browser; test on the exam machine.
- [ ] Speech is stoppable and does not trap the user; speech works offline.

## Known gaps and honest limitations

- **No real-browser or screen-reader verification was performed in this environment.** All claims above are static-code and generator-based; the manual checklist still has to be run in Chrome/Edge/Firefox and Safari, with NVDA/VoiceOver, at 200% zoom, and in Windows High Contrast.
- **No automated accessibility gate in CI.** axe-core/Lighthouse/Playwright a11y checks are not configured; regressions could slip through tests.
- **Legacy cascade and `!important` remain.** The stylesheet is a long, concatenated cascade with many `!important` rules. This slice only added a targeted override layer; it did not attempt a broad `!important` cleanup. Some legacy component rules use hardcoded colors (`#8ff0bb`, `#9db9ff`, `#9abfff`, `#b8ceff`) that may not meet contrast in all themes/surfaces and were left untouched to avoid visual regressions.
- **Focus management is mostly in JS and was not changed.** Dialog focus return, command-palette navigation, sidebar focus trap, and `inert` handling exist but need manual keyboard/screen-reader verification; this slice only styles focus indicators.
- **`dialog:focus-visible` is an edge case.** Most dialogs move focus to an inner control, so the inset dialog ring rarely shows; behavior varies across browsers. Native modal semantics and `closedby="any"` fallback still need per-browser checks.
- **Projector skip link added.** `projector.html` now opens with `<a class="skip-link" href="#screen">Bỏ qua tới nội dung câu hỏi</a>` and the stage `<section id="screen" tabindex="-1">` receives focus so keyboard users can bypass the top bar; the remaining single-stage caveat is that the projector is still designed primarily for a passive audience.
- **Live regions may be verbose.** The whole Roulette question card and projector draw overlay use `aria-live="polite"`/`role="status"`; screen readers may read more than desired when the card swaps. Needs manual tuning.
- **`lang` switching.** Pages declare `lang="vi"`. If the app's language setting switches UI copy to English, the `html[lang]` attribute is not updated by CSS; verify in JS and update if the setting is exposed.
- **Manifest/app icons.** Only SVG and 180×180 PNG icons exist; there is no 192/512 PNG pair and no maskable icon. The manifest now references only files that exist. Installing as a PWA on platforms that require PNG 192/512 or maskable icons needs those assets generated.
- **Generated `app/shell.css` filter quirk.** As described above, comment-preceded type/`@media` rules can be dropped from the generated shell; future CSS additions must respect it or the tool should be fixed.
- **Contrast numbers are targets, not audited values.** The manga palette (washi `#F7F3E8`, ink `#111114`, vermilion `#E63946` with `#FFFDF8` text, dark `#111114`/`#F7F4EC`) keeps its core text pairs at AA or better, but disabled states and legacy component colors still require an automated contrast audit in the browser.
- **Print and forced-colors of complex components.** Print hides chrome and forced colors remap many legacy pieces; new components added later must be checked in both.
- **No captions/transcripts, no voice-input support, and no custom color themes** beyond light/dark; browser speech quality/availability depends on the device and is not guaranteed on all platforms.

## Reporting accessibility issues

File an issue with: page/URL, browser and version, assistive technology and version, theme (light/dark), zoom/forced-colors/reduced-motion settings, steps to reproduce, expected vs. actual behavior, and whether it is a blocker for exam operation. Do not include real student names, grades, or private question content — use demo mode and synthetic data.
