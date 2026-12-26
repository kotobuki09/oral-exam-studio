# Changelog

All notable changes to Oral Exam Studio are documented here.

This changelog follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added

- **Clear/reset controls**: scoped destructive actions for the question bank, the roster (students with recorded attempts are kept to protect grades), the draw history, one exam, and the whole course workspace — gathered in "Cài đặt & sao lưu", each with an exact preview of what is deleted and kept, a typed `XOA` confirmation for the workspace wipe, an automatic undo backup, and audit-log entries.
- **Rebuilt Manga Editorial cover**: native-size artwork with 1.5× `-hd` companions (never upscaled at 1×), a hand-traced vector wordmark (`app/wordmark.js`), the favicon-mark brand lockup, a sticky cover bar, and a built-in quick guide. Regeneration scripts live in `tools/cover-art/`.
- **Multilingual README**: full English, Italian, and Vietnamese editions with a language switcher (`docs/README.it.md`, `docs/README.vi.md`) and refreshed screenshots of every surface in both themes.
- **Trilingual app UI**: Vietnamese, English, and Italian across Studio, Roulette, the draw overlay, and the Projector. A leaf `i18n` module (998-entry dictionaries keyed by the Vietnamese source, graceful Vietnamese fallback for uncovered strings) keeps the answer-free projector boundary; the choice is a per-browser preference with a `VI → EN → IT` switcher beside the theme toggle on every surface, and tests enforce that every wrapped string has both translations.

### Fixed

- **Random selection made honest end to end**: imported questions merge into the running non-repeating bag at random positions (`mergeIntoBag`) instead of appending as a file-order tail; `capacity` now counts guaranteed seats by consumed families without reuse (and by questions with reuse) and no longer over-reports — 0 over-reports across a 5,000-case brute-force audit, runtime-verified on fresh browser profiles.
- **No more wasted width on wide screens**: the content caps that squeezed every surface into a narrow centered column are gone — studio pages now run to `--content-max` (the Forest skin's own 100rem override included), the roulette page and its drawn-question card fill their column (the 52rem/68rem theme caps raised), the reel grows to 56rem, and the projector stage covers ~90% of the screen (arena side padding 5vw → 1.5vw). Long presentation prompts stay readable with a 56ch cap.
- **Reliable sticky top bar and dark-theme parity** across Studio, Roulette, Projector, and the cover, including native scrollbars.

## [2.1.0] - 2026-12-25

### Security

- **Removed the default projector relay**: `/api/projector-sync` and its global, unauthenticated fallback state are gone. Studio, Roulette, and Projector sync over `BroadcastChannel` + `localStorage` within one browser profile and origin; the local server binds to `127.0.0.1` by default.
- **Removed the client-readable TTS secret**: builds and the local server no longer inject `APP_TTS_TOKEN` into HTML. Speech uses the browser's `SpeechSynthesis` only by default; no browser path calls the paid TTS proxy.
- **Staged service-worker updates**: a new worker waits instead of calling `skipWaiting()` on install. Operators confirm updates explicitly, and the app refuses to swap versions while an attempt is live. Installation fails as a whole rather than serving a partial offline cache.

### Added

- **Backup format v2**: SHA-256 content checksum, format/course/app metadata and counts; restore validates integrity, shows a dry-run diff, and creates/downloads an automatic rollback snapshot before applying. Legacy v1 backups remain restorable.
- **Durability foundation**: repository seam and non-prompting `storageHealth()` diagnostics in `app/db.js`, with the storage-record redesign explicitly evidence-gated.
- **Operator runbook and operations docs**: `docs/OPERATOR_RUNBOOK.md`, `docs/OPERATIONS.md`, `docs/ACCESSIBILITY.md`, and `docs/DECISIONS.md`.
- **Keyboard and reading support**: visible focus rings, skip-link reveal, coarse-pointer target sizing, command-palette combobox/listbox semantics, native dialog focus handling, and reduced-motion/forced-colors/print styles. Manual verification evidence is recorded in `docs/ACCESSIBILITY.md`.
- **Manifest integrity**: references only shipped icons and declares route shortcuts instead of dead 512px icon paths.
- **Application version metadata** for backup metadata and diagnostics, stamped by the production build and local server.

### Changed

- **Komorebi Classroom design**: a shared token-based stylesheet replaces the accumulated visual override cascades. All four pages use the same warm paper, sumi ink, restrained vermilion, responsive light/dark themes, and Vietnamese classroom typography.
- **Quieter interface**: removed decorative chapter labels, repeated English eyebrows, vertical labels, speed lines, and redundant overview badges. The countryside frames the workspace and original hedgehog illustrations identify actions. Exam controls remain visible and calm.
- **Smaller shared CSS**: `app/shell.css` is now a generated compatibility alias for cached HTML. `app/styles.css` is the single design source for Studio, Roulette, and Projector.

### Fixed

- **Projector isolation**: channels and storage are scoped by course and demo mode. Mismatched payloads are rejected, and a direct projector open no longer restores a stale student question.
- **Selected course persists** when moving between Studio and Roulette.
- **Staged updates use the installed cache** while the new service worker waits for confirmation.
- **Roulette backups use protected v2 export** with the content checksum and restore verification.
- **Malformed Roulette URL hashes** show a recoverable state instead of throwing.
- **Failed writes no longer clear selection or show success**.
- **Command palette announces its active option** with combobox/listbox semantics and keyboard state.


## [2.0.0] - 2026-11-14

### Added

- **1-Click Rapid Grading (`/5` & `/10`)**: Single-score quick buttons and dropdowns for per-question (`/5`) and combined attempt (`/10`) grading in `studio.html#exam`, powered by lossless `splitQuestionScore()` distribution across the `2/2/1` rubric.
- **Cross-Context Real-Time Projector Sync**: Added `/api/projector-sync` relay in `server.mjs` alongside `BroadcastChannel` and `localStorage` so standalone `projector.html#screen-...` tabs stay synchronized even under Chrome Third-Party Storage Partitioning.
- **Standalone Projector Draw Button**: Added `↻ Rút câu mới` (`#proj-draw-btn`) directly in the projector top bar and immediate Question Card rendering on load.
- **10-Step Workflow State Machine & Pre-Flight Readiness Strip**: Visual readiness checklist on the Overview dashboard (`studio.html#home`) and explicit state machine bar (`IDLE` through `COMPLETED`) in the Exam Room (`studio.html#exam`).
- **3 Experience Modes (`Focused`, `Balanced`, `Showtime`)**: Instant toggle between `<50ms` rapid exam-room reveal and full 3-reel game-show stage animation.
- **Unified Academic Precision × Game-Show Stage Design System**: Standardized color tokens, full-bleed `#101827` dark stage on `projector.html`, and zero decorative AI-slop indicators.

### Changed

- Unconstrained Question 2 reveal (`revealSecond`) so instructors can open Question 2 at any time before or after grading Question 1.
- Collapsed the detailed 3-criterion (`2/2/1`) rubric into an optional `<details>` drawer to keep the primary grading console compact.
- Updated `sw.js` cache version and bypassed `/api/` routes for real-time sync endpoints.

## [1.0.0] - 2026-11-14

### Added

- One-screen question roulette with no repeats until the question bank is exhausted.
- Full studio for rosters, exams, grading, analytics, templates, and backups.
- Answer-free projector display.
- JSON, CSV, and XLSX question import.
- Offline-first progressive web app.
- Three-criterion grading in 0.25-point steps.
- Synthetic demo mode.
- CI coverage for tests, build, and the public-data safety gate.
