# Architecture

Oral Exam Studio is a local-first web application built with vanilla ES modules, zero runtime dependencies, and a strict Content Security Policy (`default-src 'self'; script-src 'self'; style-src 'self'`).

## Module Map

- **`app/core.js`** — Pure domain logic with zero DOM or network dependencies:
  - Question bank validation, duplicate detection, and capacity simulation
  - Non-repeating A/B question pair selection (`drawPair`) and unconstrained Question 2 exposure (`revealSecond`)
  - Lossless single-score to 3-criterion distribution (`splitQuestionScore`) and `0.25`-step rubric calculation (`scoreTotal`)
  - Answer-free projector DTO whitelist (`publicProjection`)
  - CSV/XLSX row parsing and formula-injection neutralization (`safeCell`, `toCSV`)
- **`app/db.js`** — IndexedDB persistence layer storing a single `workspace` record per course and mode (`real` vs `demo`) with atomic read-modify-write transactions and optimistic revision locking.
- **`app/app.js`** — Full Instructor Studio UI (`index.html`, with `studio.html` alias):
  - Overview Dashboard with 5-pill **Pre-Flight Readiness Strip**
  - Live Exam Console with **10-Step Workflow State Machine**, **Experience Mode selector (`Focused` / `Balanced` / `Showtime`)**, and **1-Click Grading (`/5` per question or `/10` combined)**
  - Question Bank inspector, Class Roster manager, Gradebook, Analytics, Templates, and Backup/Restore
- **`app/roulette.js` & `app/roulette-core.js`** — One-screen classroom draw (`roulette.html`) with a non-repeating shuffled bag cycle, three-column draw animation, cinema mode, and countdown timer.
- **`app/casino-roll.js`** — Three-column question draw sequence (`Lecture · Topic · Question ID`) with procedural WebAudio synthesis and `prefers-reduced-motion` / `Esc` skip support.
- **`app/projector.js`** — Student-facing answer-free display (`projector.html`) with responsive light and dark themes. Imports neither `core.js` nor `db.js`; receives answer-free question DTOs over same-browser `BroadcastChannel` + `localStorage`.
- **`app/projector-sync.js`** — Lightweight course/mode scope helpers for projector URLs, channel names, storage keys, and payload validation. This module has no browser storage or grading dependencies.
- **`app/speech.js`** — Read-aloud via the browser's built-in `SpeechSynthesis` voices; auto-read defaults OFF with explicit autoplay gating. No TTS token or provider key is shipped to the client.
- **`app/xlsx.js`** — Dependency-free XLSX reader and writer.
- **`server.mjs`** — Local static file server with strict security headers, bound to the loopback interface (`127.0.0.1`) by default. The default product exposes no `/api/projector-sync` relay and no API endpoints.
- **`sw.js`** — Offline-first Service Worker precaching the app shell and using staged, operator-confirmed updates: a new version installs and waits instead of swapping assets under a live exam.

## Data-Flow & Security Boundary

```text
[Instructor Studio (index.html)] ──(C.publicProjection whitelist)──▶ [BroadcastChannel + localStorage (same browser/origin)] ──▶ [Student Stage (projector.html)]
```

1. **Authoritative Lock Before Animation**: Question pairs are committed to IndexedDB before any reel animation starts.
2. **Answer-Free Projector**: `projector.html` never receives `expected_key_points`, `rubric`, `common_misconceptions`, or instructor feedback.
3. **Same-Browser Sync Only by Default**: Studio and Projector must share scheme, host, port, browser, and profile. There is no network relay by default; cross-device/paired mode is not a default feature and needs a separate approved design (see [DECISIONS.md](DECISIONS.md)).
4. **Backup Format v2**: Backups carry an explicit format version and content checksum, restore dry-runs before applying, and an automatic rollback snapshot is taken before a restore is applied.
5. **Browser Speech Default**: Read-aloud uses `SpeechSynthesis`; no server-side TTS proxy, client-readable token, or provider secret is part of the default build.
6. **Shared Stylesheet**: `app/styles.css` is the only design source. Every page loads it directly. `node tools/page-css.mjs` generates the tiny `app/shell.css` compatibility import for cached HTML, and `node tools/page-css.mjs --check` verifies that alias. See [ACCESSIBILITY.md](ACCESSIBILITY.md) for accessibility behavior and [DESIGN.md](../DESIGN.md) for the visual system.
