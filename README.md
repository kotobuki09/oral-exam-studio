<div align="center">

<img src="icon.svg" alt="Oral Exam Studio Logo" width="76" height="76">

# Oral Exam Studio

### **Spin a question. Project it on stage. Grade in one click.**
*Quay câu hỏi ngẫu nhiên · Trình chiếu độc lập cho sinh viên · Chấm điểm 1 chạm ngay trên trình duyệt*

<p>
  <a href="https://oral-studio.netlify.app/"><img src="https://img.shields.io/badge/Live_App-oral--studio.netlify.app-1D4ED8?style=for-the-badge&logo=netlify&logoColor=white" alt="Try Live on Netlify"></a>
  <a href="https://oral-studio.netlify.app/?demo=1"><img src="https://img.shields.io/badge/Try_Demo-Studio_Sandbox-047857?style=for-the-badge" alt="Try Studio Demo Sandbox"></a>
  <a href="https://oral-studio.netlify.app/roulette.html?demo=1"><img src="https://img.shields.io/badge/Quick_Spin-Roulette_Trial-b45309?style=for-the-badge" alt="Try One-Screen Roulette"></a>
</p>

<p>
  <a href="https://github.com/kotobuki09/oral-exam-studio/actions/workflows/ci.yml"><img src="https://github.com/kotobuki09/oral-exam-studio/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="CHANGELOG.md"><img src="https://img.shields.io/badge/version-2.0.0-2456C4.svg" alt="Version 2.0.0"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-1e293b.svg" alt="License: MIT"></a>
  <a href="#architecture"><img src="https://img.shields.io/badge/dependencies-0%20runtime-16734b.svg" alt="Runtime Dependencies: 0"></a>
  <a href="#verification--test-suite"><img src="https://img.shields.io/badge/tests-143%20passing-0f766e.svg" alt="Tests: 143 Passing"></a>
  <a href="#security--fairness-invariants"><img src="https://img.shields.io/badge/CSP-script--src%20'self'-172033.svg" alt="CSP: Strict Self"></a>
  <a href="docs/SELF_HOSTING.md"><img src="https://img.shields.io/badge/PWA-offline--first-6d28d9.svg" alt="PWA: Offline First"></a>
</p>

<p>
  <a href="https://oral-studio.netlify.app/"><b>Try Live App</b></a> ·
  <a href="#overview">Overview</a> ·
  <a href="#live-roulette-demo">Live Demo</a> ·
  <a href="#visual-tour">Visual Tour</a> ·
  <a href="#whats-new-in-v200">What's New</a> ·
  <a href="#quick-start">Quick Start</a> ·
  <a href="#keyboard-shortcuts">Shortcuts</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#security--fairness-invariants">Security</a>
</p>

<br>

<img src="docs/screenshots/social-preview.png" alt="Oral Exam Studio v2.0 — 1-Click Grading Console & Answer-Free Dark-Stage Projector" width="940">

<br>
<sub><b>Academic Precision × Game-Show Stage:</b> Lock the A/B question pair in IndexedDB before the first reel spins, project an answer-free dark-stage question card to Screen 2, and record official grades in a single click.</sub>

</div>

---

## Overview

Most university oral examinations are still run with a paper roster, a spreadsheet, a static PDF of questions, and a phone stopwatch. **Oral Exam Studio** replaces that fragile setup with a **local-first, zero-dependency examination control center** that runs entirely in the instructor's browser—requiring no user accounts, no cloud database, and no internet connection in the exam room.

| Challenge in Traditional Oral Exams | How Oral Exam Studio Solves It |
| :--- | :--- |
| **Question repeats & manual shuffling** | Non-repeating shuffled bag draw (`roulette-core.js`) & balanced A/B pair selection (`drawPair`) across different lectures and families. |
| **Students peeking at instructor rubrics** | Strict architectural isolation: `projector.html` never imports `core.js`, `db.js`, or the bank—only sanitized DTOs via `publicProjection()`. |
| **Slow multi-dropdown grading under pressure** | **1-Click Rapid Grading** (`/5` per question or `/10` combined) backed by lossless `splitQuestionScore()` distribution into `2/2/1` rubrics. |
| **Broken cross-window sync in modern browsers** | Triple-redundant sync (`BroadcastChannel` + `localStorage` + `/api/projector-sync`) resilient against Chrome Third-Party Storage Partitioning. |
| **Fragile exam-room Wi-Fi & lock-in** | Zero runtime npm dependencies, IndexedDB atomic transactions, offline-first Service Worker (`sw.js`), and verifiable JSON/CSV/XLSX exports. |

### Three Synchronized Surfaces

| Surface | Entry File | Role & Capabilities |
| :--- | :--- | :--- |
| **Instructor Studio (Home)** | [`index.html`](index.html) | **Full academic control center.** Manage multi-course question banks, student rosters, exam sessions, A/B draws, **1-click `/5` & `/10` rapid grading**, collapsible `2/2/1` rubric breakdown, analytics, templates, verifiable JSON backups, and built-in **Dùng thử** / **Quay dùng thử** controls. |
| **One-Screen Roulette** | [`roulette.html`](roulette.html) | **Instant classroom draw.** Spin a 3-reel slot machine (`Lecture · Difficulty · Question ID`) over a non-repeating shuffled bag. Includes live search (`/`), cinema mode (`F`), countdown timer (`T`), speech read-aloud, JSON/CSV/XLSX import, and **Dùng thử** toggle. |
| **Student Stage Projector** | [`projector.html`](projector.html) | **Full-bleed dark-stage display (`#101827`).** Renders the active question, SQL/table evidence, and live countdown timer for the candidate—plus a standalone **`↻ Rút câu mới`** draw trigger while never exposing answers or rubrics. |

---

## Live Roulette Demo

<div align="center">

<img src="docs/screenshots/draw.gif" alt="Oral Exam Studio — Live 3-Reel Question Draw & Instant Question Card Reveal" width="840">

<br>
<sub><b>Authoritative Pre-Animation Draw:</b> Press <code>Space</code> or click <b>Quay câu hỏi</b> — the question locks in IndexedDB immediately while the 3-reel stage (`BÀI · MỨC ĐỘ · MÃ`) lands smoothly onto the question card. <a href="https://oral-studio.netlify.app/"><b>Launch Live Studio →</b></a></sub>

</div>

---

## Visual Tour

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/01-roulette.png" alt="One-Screen Roulette Draw"><br>
      <sub><b>1. One-Screen Roulette (<code>roulette.html</code>)</b> — Clean Academic Precision layout with 3-reel draw header, keyboard shortcuts (<code>Space</code>, <code>/</code>), non-repeating cycle counter, and instant bank search.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/02-question.png" alt="Landed Question Card"><br>
      <sub><b>2. Landed Question &amp; Evidence Card</b> — Displays locked reel chips (<code>07 · STANDARD · L07-A03</code>), topic metadata, supporting scenario, built-in 2-minute timer, speech controls, and one-click projection.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/04-studio.png" alt="Studio Overview & Readiness Checklist"><br>
      <sub><b>3. Home Studio Overview &amp; Readiness Checklist (<code>index.html#home</code>)</b> — 5-pill pre-flight strip (Course, Bank, Roster, Session, Projector), built-in <b>Quay dùng thử</b> &amp; <b>Dùng thử</b> actions, live class progress, active A/B attempt summary, and waiting queue.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/07-exam-grading.png" alt="Live Exam Console & 1-Click Grading"><br>
      <sub><b>4. Live Exam Console &amp; 1-Click Grading (<code>index.html#exam</code>)</b> — Explicit 10-step Workflow State Machine, Experience Mode selector (<code>Tập trung · Cân bằng · Sân khấu</code>), and 1-click <code>/5</code> &amp; <code>/10</code> grading controls.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/05-projector.png" alt="Full-Bleed Dark-Stage Student Projector"><br>
      <sub><b>5. Student Stage Projector (<code>projector.html</code>)</b> — Full-bleed <code>#101827</code> dark stage with confirmed 3-reel header, high-contrast question card, <code>↻ Rút câu mới</code> button, auto-read toggle, and tabular timer.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/03-question-list.png" alt="Question Bank & Coverage Inspector"><br>
      <sub><b>6. Question Bank &amp; Topic Coverage (<code>index.html#bank</code>)</b> — Filter by lecture, group (A/B), difficulty, or keyword; inspect topic distribution; deduplicate stems; and import/export JSON, CSV, or XLSX.</sub>
    </td>
  </tr>
</table>

<div align="center">
  <img src="docs/screenshots/06-mobile.png" alt="Mobile Responsive Landed Question View" width="300"><br>
  <sub><b>Mobile &amp; Tablet Ready (<code>390×844</code>)</b> — Touch-ergonomic responsive layout showing locked reel chips and full question card on a phone or tablet.</sub>
</div>

---

## What's New in v2.0.0

### 1. Streamlined 1-Click Grading (`/5` Per Question or `/10` Combined)
Instructors no longer need to click through three separate rubric dropdowns per question during fast-paced exams:
- **1-Click Question Score (`/5`)**: Tap any quick-score pill (`0`, `1`, `2`, `2.5`, `3`, `3.5`, `4`, `4.5`, `5`) or pick from the `0.25`-step selector to grade the active question immediately.
- **1-Click Combined Attempt Score (`/10`)**: Tap a single `/10` score (`4` through `10`) to automatically split, expose, and record both Question A and Question B in one atomic transaction.
- **Lossless Rubric Distribution (`splitQuestionScore`)**: Every single-score input is losslessly distributed across the underlying `[2, 2, 1]` rubric criteria in `0.25` increments—preserving full compatibility with detailed exports, analytics, and the collapsible **Gợi ý tiêu chí & chấm chi tiết 2/2/1** drawer.
- **Unconstrained Question 2 Access**: Open Question 2 (`Câu 2 / B` / `Mở Câu 2 →`) at any moment without being blocked by Question 1's grading state.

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
- **Pre-Flight Readiness Strip (`index.html#home`)**: 5 interactive status pills verify **Course**, **Approved Question Bank**, **Class Roster**, **Exam Session**, and **Student Projector (Screen 2)** at a glance.
- **Live State Machine Bar (`index.html#exam`)**: Tracks every transition (`IDLE` → `STUDENT_SELECTED` → `DRAW_ANIMATING` → `QUESTION_1_REVEALED` → `QUESTION_2_LOCKED` → `QUESTION_2_REVEALED` → `QUESTION_2_GRADING` → `FINALIZATION_READY` → `COMPLETED` / `RECOVERABLE_ERROR`).

---

## Try Online (Hosted Demo)

No installation required—open the hosted static app directly in any modern browser (all data stays locally in your browser's IndexedDB):

| Surface | Live URL | Purpose |
| :--- | :--- | :--- |
| **Home Studio** | <https://oral-studio.netlify.app/> | Full Instructor Studio (`Tổng quan kỳ thi`, roster, bank, exam console, 1-click grading) |
| **Studio Trial Sandbox** | <https://oral-studio.netlify.app/?demo=1> | Isolated demo workspace with synthetic students & starter bank |
| **One-Screen Roulette (Trial)** | <https://oral-studio.netlify.app/roulette.html?demo=1> | Instant 3-reel classroom question spinner (`Space` to spin, `/` to search) |
| **Student Stage Projector** | <https://oral-studio.netlify.app/projector.html#screen-demo> | Answer-free full-bleed dark-stage student projection screen |

---

## Quick Start (Self-Hosted)

Requires **Node.js 18+** (or Python 3.9+ via `start_server.py` for static mode). Zero external packages to install.

```bash
git clone https://github.com/kotobuki09/oral-exam-studio.git
cd oral-exam-studio
npm start
```

Open **<http://localhost:3000/>** for **Home Studio** (override port via `PORT=8080 npm start`):
- **Instructor Studio (Home)**: `http://localhost:3000/` (or `http://localhost:3000/?demo=1` for trial mode)
- **One-Screen Roulette (Quick Spin / Trial)**: `http://localhost:3000/roulette.html?demo=1`
- **Student Projector**: `http://localhost:3000/projector.html#screen-demo`

```bash
npm test          # Run all 143 unit, security, and integration tests (node:test)
npm run build     # Emit production static site into dist/ and stamp sw.js cache
npm run verify    # Full gate: npm test + npm run build + public data safety audit
```

> [!NOTE]
> Always open the app over `http://` or `https://` (never `file://`), as IndexedDB, ES modules, and Service Workers require a standard origin.
>
> Optional server-side TTS (`POST /.netlify/functions/tts`) uses `APP_TTS_TOKEN` and `ELEVENLABS_API_KEY` / `MISTRAL_API_KEY` from `.env` (see [`.env.example`](.env.example)). When unset, speech falls back cleanly to the browser's built-in `SpeechSynthesis` API.

---

## Keyboard Shortcuts

| Context | Key | Action |
| :--- | :--- | :--- |
| **Roulette (`roulette.html`)** | `Space` | Spin and draw the next non-repeating question |
| **Roulette (`roulette.html`)** | `/` | Focus the live question bank search bar |
| **Roulette (`roulette.html`)** | `F` | Toggle distraction-free **Cinema Mode** |
| **Roulette (`roulette.html`)** | `T` | Start or toggle the 2-minute countdown timer |
| **Studio (`index.html`)** | `Ctrl + K` / `⌘ + K` | Open the quick command palette (jump across views & tools) |
| **Draw Theatre (`Balanced`/`Showtime`)** | `Esc` | Skip reel animation immediately without changing the committed draw |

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
2. **Draw & Lock Pair**: Click **BẮT ĐẦU RÚT ĐỀ**. Both Question A and Question B are atomically selected and locked in IndexedDB **before** any animation frame runs.
3. **Project & Present**: The student reads the question on `projector.html` (or listens via TTS / browser voice).
4. **Grade in 1 Click**: Click a single `/5` score for each question—or click a combined `/10` score to grade the entire attempt at once. Expand **Gợi ý tiêu chí & chấm chi tiết 2/2/1** only when granular criterion adjustments are needed.
5. **Finalize & Advance**: Click **Chốt điểm & sang SV tiếp →** to lock the official `/10` score and automatically queue the next ungraded student.

---

## Bring Your Own Questions

The public repository ships with an **80-question synthetic starter bank** (`data/demo-bank.json`). Load your own course bank in seconds:

1. Click **Nạp câu hỏi** on `roulette.html` or open **Ngân hàng câu hỏi → Nhập ngân hàng** in Home Studio (`index.html`).
2. Select a `.json`, `.csv`, or `.xlsx` file (ready-to-use templates are in [`templates/`](templates/) or the **Biểu mẫu** tab).
3. Inspect the live validation preview (accepted questions, duplicate ID handling, and advisory notes).
4. Confirm import. Loaded questions are immediately marked `APPROVED` and ready to draw.

See [`docs/ADDING_QUESTIONS.md`](docs/ADDING_QUESTIONS.md) for the complete schema specification.

---

## Architecture

```text
index.html      ──▶ app/app.js        ──▶ app/core.js           (pure domain logic, 1-score split, CSV/XLSX)
                                      └─▶ app/db.js             (IndexedDB atomic transactions + revision lock)
roulette.html   ──▶ app/roulette.js   ──▶ app/roulette-core.js  (non-repeating bag draw policy)
projector.html  ──▶ app/projector.js  ──▶ BroadcastChannel + /api/projector-sync (answer-free DTO only)
```

### Design System Tokens (`app/styles.css` → `app/shell.css`)

| Layer | Token | Hex | Purpose |
| :--- | :--- | :--- | :--- |
| **Management UI** | `--x-canvas` | `#F8FAFC` | Crisp academic slate page background |
| **Management UI** | `--x-paper` | `#FFFFFF` | Elevated card & table surface |
| **Management UI** | `--x-ink` / `--x-ink-2` | `#0F172A` / `#1E293B` | Primary & secondary deep navy typography |
| **Management UI** | `--x-accent` | `#1D4ED8` / `#2456C4` | Primary action cobalt blue |
| **Stage & Projector** | `--stage-bg` | `#101827` | Full-bleed classroom projector background |
| **Stage & Projector** | `--stage-surface` | `#18253A` | 3-reel machine & stage frame surface |
| **Stage & Projector** | `--stage-gold` | `#C7A15A` | Controlled ceremonial gold accent |

---

## Security & Fairness Invariants

> [!IMPORTANT]
> Every exam fairness rule is enforced in pure domain logic (`app/core.js`) and backed by automated tests in `tests/`—not just UI hiding.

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
