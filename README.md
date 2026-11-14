<div align="center">

<img src="icon.svg" alt="Oral Exam Studio Logo" width="76" height="76">

# Oral Exam Studio

### **Spin a question. Project it on stage. Grade in one click.**
*Quay câu hỏi ngẫu nhiên · Trình chiếu độc lập cho sinh viên · Chấm điểm 1 chạm ngay trên trình duyệt*

[![CI](https://github.com/kotobuki09/oral-exam-studio/actions/workflows/ci.yml/badge.svg)](https://github.com/kotobuki09/oral-exam-studio/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-2456C4.svg)](LICENSE)
[![Runtime Dependencies: 0](https://img.shields.io/badge/dependencies-0%20runtime-16734b.svg)](#why-zero-dependencies)
[![Tests: 141 Passing](https://img.shields.io/badge/tests-141%20passing-0f766e.svg)](#verification--test-suite)
[![CSP: Strict Self](https://img.shields.io/badge/CSP-script--src%20'self'-172033.svg)](#security--fairness-invariants)
[![PWA: Offline First](https://img.shields.io/badge/PWA-offline--first-6d28d9.svg)](#offline-first-pwa)

<p align="center">
  <a href="#overview">Overview</a> •
  <a href="#visual-tour">Visual Tour</a> •
  <a href="#whats-new-in-v20">What's New</a> •
  <a href="#quick-start">Quick Start</a> •
  <a href="#1-click-grading-workflow">1-Click Grading</a> •
  <a href="#architecture">Architecture</a> •
  <a href="#bring-your-own-questions">Import Bank</a>
</p>

<img src="docs/screenshots/draw.gif" alt="Oral Exam Studio — Live 3-Reel Question Draw, 1-Click Grading Console, and Student Projector Stage" width="920">

<sub><b>Academic Precision × Game-Show Stage:</b> Commit the question pair in IndexedDB before the first reel spins, project an answer-free question card to the classroom display, and record official grades in a single click.</sub>

</div>

---

## Overview

Most university oral examinations are still run with a paper roster, a spreadsheet, a static PDF of questions, and a phone stopwatch. **Oral Exam Studio** replaces that fragile setup with a **local-first, zero-dependency examination control center** that runs entirely in the instructor's browser—requiring no user accounts, no cloud database, and no internet connection in the exam room.

| Surface | Entry File | Role & Capabilities |
| :--- | :--- | :--- |
| **One-Screen Roulette** | [`index.html`](index.html) | **Instant classroom draw.** Spin a 3-reel slot machine (`Lecture · Difficulty · Question ID`) over a non-repeating shuffled bag. Includes live search, cinema mode (`F`), countdown timer (`T`), and JSON/CSV/XLSX bank import. |
| **Instructor Studio** | [`studio.html`](studio.html) | **Full academic control center.** Manage multi-course question banks, student rosters, exam sessions, A/B two-question draws, **1-click `/5` or `/10` rapid grading**, collapsible `2/2/1` rubric breakdown, analytics, and encrypted/verifiable JSON backups. |
| **Student Stage Projector** | [`projector.html`](projector.html) | **High-contrast dark-stage display.** Renders the active question, SQL/table evidence, and live countdown timer for the candidate—while **never** importing or exposing the question bank, expected answers, or grading rubric. |

---

## Visual Tour

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/01-roulette.png" alt="One-Screen Roulette Draw"><br>
      <sub><b>1. One-Screen Roulette (<code>index.html</code>)</b> — Clean Academic Precision layout with 3-reel draw header, keyboard shortcuts (<code>Space</code>, <code>F</code>, <code>T</code>), and non-repeating cycle counter.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/02-question.png" alt="Landed Question Card"><br>
      <sub><b>2. Landed Question &amp; Evidence Card</b> — Displays lecture metadata, group badge, scenario context, and structured prompt immediately upon reel lock.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/04-studio.png" alt="Studio Overview & Readiness Checklist"><br>
      <sub><b>3. Overview &amp; Readiness Checklist (<code>studio.html#home</code>)</b> — 5-pill pre-flight check (Course, Bank, Roster, Session, Projector), live class progress, and active candidate desk.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/07-exam-grading.png" alt="Live Exam Console & 1-Click Grading"><br>
      <sub><b>4. Live Exam Console &amp; 1-Click Grading (<code>studio.html#exam</code>)</b> — Explicit 10-step Workflow State Machine, Motion Mode selector, and 1-click quick score buttons for per-question (<code>/5</code>) or combined attempt (<code>/10</code>).</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/05-projector.png" alt="Full-Bleed Dark-Stage Student Projector"><br>
      <sub><b>5. Student Stage Projector (<code>projector.html</code>)</b> — Full-bleed <code>#101827</code> dark stage with confirmed reel header, high-contrast question card, <code>↻ Rút câu mới</code> button, and tabular countdown timer.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/03-question-list.png" alt="Question Bank & Coverage Inspector"><br>
      <sub><b>6. Question Bank &amp; Topic Coverage (<code>studio.html#bank</code>)</b> — Filter by lecture, group (A/B), difficulty, or keyword; inspect topic distribution and import/export JSON, CSV, or XLSX.</sub>
    </td>
  </tr>
</table>

<div align="center">
  <img src="docs/screenshots/06-mobile.png" alt="Mobile Responsive Layout" width="320"><br>
  <sub><b>Mobile &amp; Tablet Ready (<code>390×844</code>)</b> — Full touch ergonomics and drawer navigation for grading or drawing questions from a tablet or phone.</sub>
</div>

---

## What's New in v2.0

### 1. Streamlined 1-Click Grading (`/5` Per Question or `/10` Combined)
Instructors no longer need to click through three separate rubric dropdowns per question during fast-paced exams:
- **1-Click Question Score (`/5`)**: Tap any quick-score button (`0`, `1`, `2`, `2.5`, `3`, `3.5`, `4`, `4.5`, `5`) or pick from the `0.25`-step selector to grade the active question immediately.
- **1-Click Combined Attempt Score (`/10`)**: Tap a single `/10` score (`4` through `10`) to automatically split, expose, and record both Question A and Question B in one atomic transaction.
- **Lossless Rubric Distribution (`splitQuestionScore`)**: Every single-score input is losslessly distributed across the underlying `[2, 2, 1]` rubric criteria in `0.25` increments—preserving full compatibility with detailed exports, analytics, and the collapsible **2/2/1 Rubric Details** drawer.
- **Unconstrained Question 2 Access**: Open Question 2 (`Sang Câu 2 →` / `Mở Câu 2 →`) at any moment without being blocked by Question 1's grading state.

### 2. Multi-Transport Real-Time Projector Sync
Modern browsers enforce **Third-Party Storage Partitioning**, which isolates `BroadcastChannel` and `localStorage` when an instructor console runs inside an embedded preview or cross-context frame while `projector.html#screen-...` opens in a standalone projector tab:
- **Triple-Redundant Sync**: Every draw, reveal, and timer action broadcasts simultaneously over:
  1. Token-scoped `BroadcastChannel(screenToken)`
  2. Shared `BroadcastChannel('oral-exam-projector-sync')` + `localStorage`
  3. Low-latency `/api/projector-sync` (`GET`/`POST`) memory relay in `server.mjs`
- **Zero Dead Waiting Screens**: `projector.html` boots immediately into a live, high-contrast **Question Stage Card** and includes a dedicated **`↻ Rút câu mới`** button in the top bar for standalone projector operation.

### 3. Three Experience Modes (`Focused` · `Balanced` · `Showtime`)
Switch the exam room's visual cadence on the fly from the Live Exam Console:
- **Tập trung (`Focused` — Instant `<50ms`)**: Commits the A/B pair and reveals the question card immediately with zero modal overlay.
- **Cân bằng (`Balanced`)**: Runs the choreographed 3-reel stage draw (`Lecture · Topic · Question ID`) with cubic-bezier braking and instant `Esc` / `Skip` support.
- **Sân khấu (`Showtime`)**: Full game-show draw ceremony with procedural WebAudio sound synthesis (`tick`, `land`, `win`) and celebration burst.

### 4. Explicit 10-Step Workflow State Machine & Pre-Flight Readiness Strip
- **Pre-Flight Readiness Strip (`studio.html#home`)**: 5 interactive status pills verify **Course**, **Approved Question Bank**, **Class Roster**, **Exam Session**, and **Student Projector (Screen 2)** at a glance.
- **Live State Machine Bar (`studio.html#exam`)**: Tracks every transition (`IDLE` → `STUDENT_SELECTED` → `DRAW_ANIMATING` → `QUESTION_1_REVEALED` → `QUESTION_2_LOCKED` → `QUESTION_2_REVEALED` → `QUESTION_2_GRADING` → `FINALIZATION_READY` → `COMPLETED` / `RECOVERABLE_ERROR`).

---

## Quick Start

Requires **Node.js 18+**. Zero external packages to install.

```bash
git clone https://github.com/kotobuki09/oral-exam-studio.git
cd oral-exam-studio
npm start
```

Open **<http://localhost:3000/>** (or `<http://localhost:8765/>` when PORT is unset):
- **One-Screen Roulette**: `http://localhost:3000/?demo=1`
- **Instructor Studio**: `http://localhost:3000/studio.html?demo=1`
- **Student Projector**: `http://localhost:3000/projector.html#screen-demo`

```bash
npm test          # Run all 141 unit, security, and integration tests (node:test)
npm run build     # Emit production static site into dist/ and regenerate app/shell.css
npm run verify    # Full gate: npm test + npm run build + public data safety audit
```

> **Note:** Always open the app over `http://` or `https://` (never `file://`), as IndexedDB and Service Workers require a standard origin.

---

## 1-Click Grading Workflow

```text
┌──────────────────────┐     ┌─────────────────────────┐     ┌────────────────────────────┐
│  1. Select Student   │ ──▶ │  2. Draw & Lock Pair    │ ──▶ │  3. Project Question Card  │
│  From class queue    │     │  A/B committed to IDB   │     │  Answer-free on Screen 2   │
└──────────────────────┘     └─────────────────────────┘     └────────────────────────────┘
                                                                            │
┌──────────────────────┐     ┌─────────────────────────┐                    ▼
│  5. Complete & Next  │ ◀── │  4. Grade in 1 Click    │ ◀──────────────────┘
│  Official /10 saved  │     │  Tap /5 or combined /10 │
└──────────────────────┘     └─────────────────────────┘
```

1. **Select Student**: Pick the next candidate from the class roster or click **Sinh viên tiếp →**.
2. **Draw & Lock Pair**: Click **Bắt đầu rút đề**. Both Question A and Question B are atomically selected and locked in IndexedDB **before** any animation frame runs.
3. **Project & Present**: The student reads the question on `projector.html` (or listens via TTS / browser voice).
4. **Grade in 1 Click**: Click a single `/5` score for each question—or click a combined `/10` score to grade the entire attempt at once. Expand **Gợi ý tiêu chí & chấm chi tiết 2/2/1** only when granular criterion adjustments are needed.
5. **Finalize & Advance**: Click **Chốt điểm & sang SV tiếp →** to lock the official `/10` score and automatically queue the next ungraded student.

---

## Bring Your Own Questions

The public repository ships with an **80-question synthetic starter bank** (`data/demo-bank.json`). You can load your own course bank in seconds:

1. Click **Nạp câu hỏi** on `index.html` or open **Ngân hàng câu hỏi → Nhập ngân hàng** in `studio.html`.
2. Select a `.json`, `.csv`, or `.xlsx` file (ready-to-use templates are in [`templates/`](templates/) or the **Biểu mẫu** tab).
3. Inspect the live validation preview (accepted questions, duplicate ID handling, and advisory notes).
4. Confirm import. Loaded questions are immediately marked `APPROVED` and ready to draw.

See [`docs/ADDING_QUESTIONS.md`](docs/ADDING_QUESTIONS.md) for the complete schema specification.

---

## Architecture

```text
index.html      ──▶ app/roulette.js   ──▶ app/roulette-core.js  (non-repeating bag draw policy)
studio.html     ──▶ app/app.js        ──▶ app/core.js           (pure domain logic, 1-score split, CSV/XLSX)
                                      └─▶ app/db.js             (IndexedDB atomic transactions + revision lock)
projector.html  ──▶ app/projector.js  ──▶ BroadcastChannel + /api/projector-sync (answer-free DTO only)
```

### Design System Tokens (`app/styles.css` → `app/shell.css`)

| Layer | Token | Hex | Purpose |
| :--- | :--- | :--- | :--- |
| **Management UI** | `--x-canvas` | `#F6F8FB` | Warm academic slate page background |
| **Management UI** | `--x-paper` | `#FFFFFF` | Elevated card & table surface |
| **Management UI** | `--x-ink` / `--x-ink-2` | `#172033` / `#28364D` | Primary & secondary deep navy typography |
| **Management UI** | `--x-accent` | `#2456C4` | Primary action cobalt blue |
| **Stage & Projector** | `--stage-bg` | `#101827` | Full-bleed classroom projector background |
| **Stage & Projector** | `--stage-surface` | `#18253A` | 3-reel machine & stage frame surface |
| **Stage & Projector** | `--stage-gold` | `#C7A15A` | Controlled ceremonial gold accent |

---

## Security & Fairness Invariants

- **Authoritative Pre-Animation Lock**: `C.drawPair()` commits inside IndexedDB **before** the first reel animation frame executes. Skipping or refreshing never alters the drawn questions.
- **Null vs. Zero Integrity**: `null` (*ungraded*) and `0` (*graded zero*) are strictly distinct across domain logic, UI badges, gradebook exports, and analytics.
- **Answer-Free Projector by Construction**: `projector.html` never imports `core.js`, `db.js`, or the question bank. `C.publicProjection()` strips `expected_key_points`, `rubric`, `common_misconceptions`, and instructor notes before broadcasting.
- **CSV Formula-Injection Defense**: `C.safeCell()` neutralizes leading `=`, `+`, `-`, `@`, and control characters (`\u0000`–`\u001F`, `\u007F`, `\u0085`), and `C.toCSV()` strips bare `CR`/`LF` inside cells.
- **Strict Content Security Policy**: Every HTML entry point and `_headers` enforces `default-src 'self'; script-src 'self'; style-src 'self'; object-src 'none'`.

---

## Verification & Test Suite

Run the complete verification pipeline before deploying:

```bash
npm run verify
```

| Test Suite | File | What It Verifies |
| :--- | :--- | :--- |
| **Core & Draw Policy** | `tests/roulette.test.mjs` | Non-repeating bag cycle, pure draw rules, CSP-safe reel markup |
| **Database & Concurrency** | `tests/db.test.mjs` | Atomic transactions, optimistic locking, revision conflicts |
| **Dual-Screen & 1-Score Grading** | `tests/roadmap-phase2.test.mjs` | Heartbeat monitor, popup-blocker fallback, fullscreen sync, `splitQuestionScore` `/5` & `/10`, unconstrained Question 2 reveal |
| **Security Surface** | `tests/security.test.mjs` | TTS token gate (`x-app-token`), CSV injection neutralization, strict CSP headers |
| **Student & Bank Importers** | `tests/student-import.test.mjs`, `tests/import-formats.test.mjs` | 3-column & 19-column lecturer CSV mapping, XLSX/JSON round-trip |
| **Templates & Auto-Read** | `tests/templates.test.mjs`, `tests/autoread.test.mjs` | Sample downloads, upload wiring, projector speech synthesis |
| **Public Tree Audit** | `tools/check-public.mjs` | Ensures zero real student rosters, grades, private banks, or API keys exist in the repository |

---

## Documentation Index

- [Adding & Formatting Questions (`docs/ADDING_QUESTIONS.md`)](docs/ADDING_QUESTIONS.md)
- [Architecture & Data Boundaries (`docs/ARCHITECTURE.md`)](docs/ARCHITECTURE.md)
- [Privacy & Local-First Storage (`docs/PRIVACY.md`)](docs/PRIVACY.md)
- [Self-Hosting & Static Deployment (`docs/SELF_HOSTING.md`)](docs/SELF_HOSTING.md)
- [Changelog (`CHANGELOG.md`)](CHANGELOG.md)
- [Contributing Guidelines (`CONTRIBUTING.md`)](CONTRIBUTING.md)

## License

Released under the [MIT License](LICENSE).
