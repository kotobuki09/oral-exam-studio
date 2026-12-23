# Changelog

All notable changes to Oral Exam Studio are documented here.

This changelog follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Security

- **Removed the default projector relay**: `/api/projector-sync` and its global, unauthenticated fallback state are gone. Studio, Roulette, and Projector sync over `BroadcastChannel` + `localStorage` within one browser profile and origin; the local server binds to `127.0.0.1` by default.
- **Removed the client-readable TTS secret**: builds and the local server no longer inject `APP_TTS_TOKEN` into HTML. Speech uses the browser's `SpeechSynthesis` only by default; no browser path calls the paid TTS proxy.
- **Staged service-worker updates**: a new worker waits instead of calling `skipWaiting()` on install. Operators confirm updates explicitly, and the app refuses to swap versions while an attempt is live. Installation fails as a whole rather than serving a partial offline cache.

### Added

- **Backup format v2**: SHA-256 content checksum, format/course/app metadata and counts; restore validates integrity, shows a dry-run diff, and creates/downloads an automatic rollback snapshot before applying. Legacy v1 backups remain restorable.
- **Durability foundation**: repository seam and non-prompting `storageHealth()` diagnostics in `app/db.js`, with the storage-record redesign explicitly evidence-gated.
- **Operator runbook and operations docs**: `docs/OPERATOR_RUNBOOK.md`, `docs/OPERATIONS.md`, `docs/ACCESSIBILITY.md`, and `docs/DECISIONS.md`.
- **Accessibility layer**: visible focus rings, skip-link reveal, coarse-pointer target sizing, reduced-motion/forced-colors/high-contrast handling; honest manual verification checklist in `docs/ACCESSIBILITY.md`.
- **Manifest integrity**: references only shipped icons and declares route shortcuts instead of dead 512px icon paths.
- **Application version metadata** for backup metadata and diagnostics, stamped by the production build and local server.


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
