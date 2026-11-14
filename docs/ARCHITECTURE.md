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
- **`app/roulette.js` & `app/roulette-core.js`** — One-screen classroom draw (`roulette.html`) with a non-repeating shuffled bag cycle, 3-reel physics animation, cinema mode, and countdown timer.
- **`app/casino-roll.js`** — Choreographed 3-reel Question Draw Theatre (`Lecture · Topic · Question ID`) with procedural WebAudio synthesis and `prefers-reduced-motion` / `Esc` skip support.
- **`app/projector.js`** — Student-facing dark-stage display (`projector.html`). Imports neither `core.js` nor `db.js`; receives answer-free question DTOs over `BroadcastChannel`, `localStorage`, and `/api/projector-sync`.
- **`app/xlsx.js`** — Dependency-free XLSX reader and writer.
- **`server.mjs`** — Local HTTP server with static file serving, strict security headers, and `/api/projector-sync` real-time cross-context state relay.
- **`sw.js`** — Offline-first Service Worker precaching static assets while bypassing `/api/` endpoints.
- **`netlify/functions/tts.mjs`** — Optional token-gated (`x-app-token`) Text-to-Speech proxy with automatic browser voice fallback (`app/speech.js`).

## Data-Flow & Security Boundary

```text
[Instructor Studio (index.html)] ──(C.publicProjection whitelist)──▶ [BroadcastChannel / /api/projector-sync] ──▶ [Student Stage (projector.html)]
```

1. **Authoritative Lock Before Animation**: Question pairs are committed to IndexedDB before any reel animation starts.
2. **Answer-Free Projector**: `projector.html` never receives `expected_key_points`, `rubric`, `common_misconceptions`, or instructor feedback.
3. **CSS Pipeline**: Edit `app/styles.css` and run `node tools/page-css.mjs` to generate `app/shell.css` (checked in CI via `node tools/page-css.mjs --check`).
