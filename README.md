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
  <a href="#verification--test-suite"><img src="https://img.shields.io/badge/tests-all%20passing-171717.svg" alt="Tests: All Passing"></a>
  <a href="#security--fairness-invariants"><img src="https://img.shields.io/badge/CSP-script--src%20'self'-172033.svg" alt="CSP: Strict Self"></a>
  <a href="docs/SELF_HOSTING.md"><img src="https://img.shields.io/badge/PWA-offline--first-262626.svg" alt="PWA: Offline First"></a>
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

<img src="docs/screenshots/social-preview.png" alt="Oral Exam Studio v2.0 — Japanese Editorial × Manga/Anime Studio & Draw Sequencer" width="940">

<br>
<sub><b>Bold Japanese Editorial × Manga/Anime Design × Answer-Free Stage:</b> Lock the A/B question pair in IndexedDB before drawing, run the 3-column <b>Editorial Broadcast Draw Sequencer</b> on Screen 2 (synced Light &amp; Dark), and record official grades in a single click.</sub>

</div>

---

## Overview

Most university oral examinations are still run with a paper roster, a spreadsheet, a static PDF of questions, and a phone stopwatch. **Oral Exam Studio** replaces that fragile setup with a **local-first, zero-dependency examination control center** that runs entirely in the instructor's browser—requiring no user accounts, no cloud database, and no internet connection in the exam room.

| Challenge in Traditional Oral Exams | How Oral Exam Studio Solves It |
| :--- | :--- |
| **Question repeats & manual shuffling** | Non-repeating shuffled bag draw (`roulette-core.js`) & balanced A/B pair selection (`drawPair`) across different lectures and families. |
| **Students peeking at instructor rubrics** | Strict architectural isolation: `projector.html` never imports `core.js`, `db.js`, or the bank—only sanitized answer-free DTOs via `publicProjection()`. Expected answers live exclusively inside instructor panels (`Chỉ giảng viên · Không hiện trên màn chiếu`). |
| **Slow multi-dropdown grading under pressure** | **1-Click Rapid Grading** (`/5` per question or `/10` combined) backed by lossless `splitQuestionScore()` distribution into `2/2/1` rubrics. |
| **Broken cross-window sync in modern browsers** | Same-browser sync over `BroadcastChannel` + `localStorage` between Studio and the projector in one browser profile and origin—no network relay or server API required. |
| **Fragile exam-room Wi-Fi & lock-in** | Zero runtime npm dependencies, IndexedDB atomic transactions, offline-first Service Worker (`sw.js`), and verifiable JSON/CSV/XLSX exports (answers optional). |

### Three Synchronized Surfaces

| Surface | Entry File | Role & Capabilities |
| :--- | :--- | :--- |
| **Instructor Studio (Home)** | [`index.html`](index.html) | **Full academic control center.** Manage multi-course question banks, student rosters, exam sessions, A/B draws, **1-click `/5` & `/10` rapid grading**, collapsible `2/2/1` rubric breakdown, instructor-only expected answer panels, analytics, templates, verifiable JSON backups, and synced Light/Dark theme. |
| **One-Screen Roulette** | [`roulette.html`](roulette.html) | **Instant classroom draw.** Spin a 3-column selector (`Bài · Mức độ · Mã`) over a non-repeating shuffled bag, broadcasting question-free `rollCue` updates to Screen 2. Includes live search (`/`), cinema mode (`F`, hides instructor answers), countdown timer (`T`), browser speech read-aloud (**OFF by default**), JSON/CSV/XLSX import, and **Dùng thử** mode. |
| **Student Stage Projector** | [`projector.html`](projector.html) | **Theme-synced manga-editorial display (washi `#F7F3E8` / sumi `#111114`).** Features the **Editorial Broadcast Draw Sequencer**, high-contrast answer-free question card, standalone **`↻ Rút câu mới`** draw trigger, **`Tự động đọc: TẮT`** (default OFF), and **`Giao diện: Sáng / Tối`** toggle synced across tabs. |

---

## Live Draw Sequencer Demo

<div align="center">

<img src="docs/screenshots/draw.gif" alt="Oral Exam Studio — Editorial Broadcast Draw Sequencer Animation" width="840">

<br>
<sub><b>Editorial Broadcast Draw Sequencer (Dark Mode):</b> A calm, neutral 3-column odometer ticker (<code>01 · BÀI HỌC</code>, <code>02 · CHỦ ĐỀ</code>, <code>03 · MÃ CÂU HỎI</code>) with a top <code>2px</code> progress bar, lock checkmarks (<code>0 / 3 → 3 / 3</code>), clickable early column lock, <code>Space</code> skip, and a subtle monochrome hairline ripple pulse — respecting <code>prefers-reduced-motion</code>. <a href="https://oral-studio.netlify.app/projector.html"><b>Open Projector Demo →</b></a></sub>

</div>

<br>

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/08-draw-sequencer-light.png" alt="Editorial Broadcast Draw Sequencer — Light Mode"><br>
      <sub><b>Light Mode (washi <code>#F7F3E8</code> / ink <code>#111114</code> / vermilion <code>#E63946</code>)</b> — Heavy ink frames, hard print shadows, omikuji cards with colored top bars, striped progress bar, locked check badge and crisp mono readouts.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/09-draw-sequencer-dark.png" alt="Editorial Broadcast Draw Sequencer — Dark Mode"><br>
      <sub><b>Dark Mode (<code>#0A0A0A</code> / <code>#141414</code>)</b> — Full theme parity synced across Studio, Roulette, and Projector tabs via <code>oral-studio-theme</code>, with live tabular typography and <code>Bỏ qua Space</code>.</sub>
    </td>
  </tr>
</table>

---

## Visual Tour

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/01-roulette.png" alt="One-Screen Roulette Draw"><br>
      <sub><b>1. One-Screen Roulette (<code>roulette.html</code>)</b> — Bold manga-editorial layout with 3-slot omikuji draw cards, chapter ribbon and vertical seal tag, keyboard shortcuts (<code>Space</code>, <code>/</code>), non-repeating cycle counter, theme switcher, and instant bank search.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/02-question.png" alt="Landed Question Card with Instructor-Only Answer Panel"><br>
      <sub><b>2. Landed Question &amp; Instructor-Only Answer Panel</b> — Displays locked chips, supporting scenario, and expected key points tagged <b>Chỉ giảng viên · Không hiện trên màn chiếu</b> (hidden automatically in Cinema mode and never sent to Screen 2).</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/04-studio.png" alt="Studio Overview & Readiness Checklist"><br>
      <sub><b>3. Home Studio Overview &amp; Readiness Checklist (<code>index.html#home</code>)</b> — 6-pill pre-flight strip (Course, Bank, Roster, Session, Backup, Projector), warm sumi sidebar shell, <b>Quay dùng thử</b> &amp; <b>Dùng thử</b> actions, live class progress, and waiting queue.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/07-exam-grading.png" alt="Live Exam Console & 1-Click Grading"><br>
      <sub><b>4. Live Exam Console &amp; 1-Click Grading (<code>index.html#exam</code>)</b> — Explicit Workflow State Machine, Experience Mode selector (<code>Tức thì · Cân bằng · Sân khấu</code>), instructor answer reference, and 1-click <code>/5</code> &amp; <code>/10</code> grading controls.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/05-projector.png" alt="Answer-Free Dark-Mode Student Projector"><br>
      <sub><b>5. Student Stage Projector (<code>projector.html</code>)</b> — Clean dark-mode question stage with confirmed 3-column summary, answer-free question card, <code>↻ Rút câu mới</code> button, <code>Tự động đọc: TẮT</code> (default OFF), and synced <code>Giao diện: Tối</code> toggle.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/03-question-list.png" alt="Question Bank & Coverage Inspector"><br>
      <sub><b>6. Question Bank &amp; Topic Coverage (<code>index.html#bank</code>)</b> — Group by lecture, topic, flat list, or A/B; inspect optional answer badges (<code>Có đáp án</code>); deduplicate stems; and import/export JSON, CSV, or XLSX.</sub>
    </td>
  </tr>
</table>

<div align="center">
  <img src="docs/screenshots/06-mobile.png" alt="Mobile Responsive Landed Question View" width="300"><br>
  <sub><b>Mobile &amp; Tablet Ready (<code>390×844</code>)</b> — Touch-ergonomic responsive layout showing locked chips and full question card on a phone or tablet.</sub>
</div>

---

## What's New in v2.0.0

### 1. Streamlined 1-Click Grading (`/5` Per Question or `/10` Combined)
Instructors no longer need to click through three separate rubric dropdowns per question during fast-paced exams:
- **1-Click Question Score (`/5`)**: Tap any quick-score pill (`0`, `1`, `2`, `2.5`, `3`, `3.5`, `4`, `4.5`, `5`) or pick from the `0.25`-step selector to grade the active question immediately.
- **1-Click Combined Attempt Score (`/10`)**: Tap a single `/10` score (`4` through `10`) to automatically split, expose, and record both Question A and Question B in one atomic transaction.
- **Lossless Rubric Distribution (`splitQuestionScore`)**: Every single-score input is losslessly distributed across the underlying `[2, 2, 1]` rubric criteria in `0.25` increments—preserving full compatibility with detailed exports, analytics, and the collapsible **Gợi ý tiêu chí & chấm chi tiết 2/2/1** drawer.
- **Unconstrained Question 2 Access**: Open Question 2 (`Câu 2 / B` / `Mở Câu 2 →`) at any moment without being blocked by Question 1's grading state.

### 2. Same-Browser Real-Time Projector Sync
Studio and the student projector sync within the **same browser profile and origin** (for example `http://localhost:3000/` and `http://localhost:3000/projector.html`):
- **Same-Origin Sync**: Every draw, reveal, and timer action broadcasts over the token-scoped `BroadcastChannel(screenToken)` plus the shared `BroadcastChannel('oral-exam-projector-sync')` and same-origin `localStorage`, so sync works offline with no HTTP endpoint.
- **No Network Relay by Default**: The former `/api/projector-sync` relay in `server.mjs` has been removed from the default product. Cross-browser, cross-profile, private-window, and cross-device projector sync is not part of the default product and requires a separate approved design (see [`docs/DECISIONS.md`](docs/DECISIONS.md), ADR-001).
- **Zero Dead Waiting Screens**: `projector.html` boots immediately into a live, high-contrast **Question Stage Card** and includes a dedicated **`↻ Rút câu mới`** button in the top bar for standalone projector operation.

### 3. Editorial Broadcast Draw Sequencer & Theme Parity
- **Manga Editorial Draw Sequencer (`projector.html`)**: A bold ink-framed omikuji deck with 3 vertical odometer columns (`01 · BÀI HỌC`, `02 · CHỦ ĐỀ`, `03 · MÃ CÂU HỎI`), colored top bars, striped progress bar, clickable early lock, `Space` skip, hard print shadows and full `prefers-reduced-motion` support.
- **Synced Light & Dark Themes**: Toggle between crisp Light (`#FFFFFF`) and Dark (`#0A0A0A`) across Instructor Studio, Roulette, and Projector seamlessly via shared `oral-studio-theme` storage sync.
- **Question-Free Live `rollCue`**: When spinning on `roulette.html`, Screen 2 previews the live draw cadence using only `{ lecture_ids, topic_vi, question_id, values }`—never transmitting question text, expected answers, or rubrics.
- **Browser Speech Default, Auto-Read OFF**: Projector read-aloud uses the browser's built-in speech synthesis (`SpeechSynthesis`) and starts explicitly **OFF** (`Tự động đọc: TẮT`) with autoplay gating so Chrome logs zero `AudioContext` warnings on load. No TTS token or provider secret is shipped to the client.

### 4. Optional Answers & Strict Instructor-vs-Projector Separation
- **Answers Optional on Import**: Import CSV, XLSX, or JSON question banks with **or without** expected answers / rubrics. Rows without answers are accepted cleanly and ready to draw immediately.
- **Strict Separation**: Expected key points render exclusively in instructor surfaces (`Chỉ giảng viên · Không hiện trên màn chiếu`), auto-hide in Roulette Cinema Mode (`F`), and are stripped structurally by `sanitizeProjectorDTO()` / `PROJECTOR_ALLOWED_KEYS` on `projector.html`.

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

Open **<http://localhost:3000/>** for **Home Studio** (override port via `PORT=8080 npm start`). By default the local server binds to the loopback interface (`127.0.0.1`) only, so only this machine can reach it. Open Studio and the projector in the **same browser profile**:
- **Instructor Studio (Home)**: `http://localhost:3000/` (or `http://localhost:3000/?demo=1` for trial mode)
- **One-Screen Roulette (Quick Spin / Trial)**: `http://localhost:3000/roulette.html?demo=1`
- **Student Projector** (same-browser sync): `http://localhost:3000/projector.html#screen-demo`

```bash
npm test          # Run the unit, security, and integration tests (node:test)
npm run build     # Emit production static site into dist/ and stamp sw.js cache
npm run verify    # Full gate: npm test + npm run build + public data safety audit
```

> [!NOTE]
> Always open the app over `http://` or `https://` (never `file://`), as IndexedDB, ES modules, and Service Workers require a standard origin.
>
> Projector auto-read defaults to **OFF** (`Tự động đọc: TẮT`) and uses the browser's built-in `SpeechSynthesis` voices. No server-side TTS proxy, client-readable token, or provider key is part of the default product. See [`docs/OPERATIONS.md`](docs/OPERATIONS.md) and ADR-002 in [`docs/DECISIONS.md`](docs/DECISIONS.md).

---

## Keyboard Shortcuts

| Context | Key | Action |
| :--- | :--- | :--- |
| **Roulette (`roulette.html`)** | `Space` | Spin and draw the next non-repeating question |
| **Roulette (`roulette.html`)** | `/` | Focus the live question bank search bar |
| **Roulette (`roulette.html`)** | `F` | Toggle distraction-free **Cinema Mode** (hides instructor answers) |
| **Roulette (`roulette.html`)** | `T` | Start or toggle the 2-minute countdown timer |
| **Projector (`projector.html`)** | `Space` | Skip active Editorial Draw Sequencer immediately to the question card |
| **Projector (`projector.html`)** | `A` | Toggle browser-speech auto-read (**OFF** by default) |
| **Studio (`index.html`)** | `Ctrl + K` / `⌘ + K` | Open the quick command palette (jump across views & tools) |
| **Draw Sequencer / Modal** | `Esc` | Skip animation immediately without changing the committed draw |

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
3. **Project & Present**: The student reads the question on `projector.html` (or listens via the browser's speech synthesis).
4. **Grade in 1 Click**: Click a single `/5` score for each question—or click a combined `/10` score to grade the entire attempt at once. Expand **Gợi ý tiêu chí & chấm chi tiết 2/2/1** only when granular criterion adjustments are needed.
5. **Finalize & Advance**: Click **Chốt điểm & sang SV tiếp →** to lock the official `/10` score and automatically queue the next ungraded student.

---

## Bring Your Own Questions

The public repository ships with an **80-question synthetic starter bank** (`data/demo-bank.json`). Load your own course bank in seconds:

1. Click **Nạp câu hỏi** on `roulette.html` or open **Ngân hàng câu hỏi → Nhập ngân hàng** in Home Studio (`index.html`).
2. Select a `.json`, `.csv`, or `.xlsx` file (ready-to-use templates are in [`templates/`](templates/) or the **Biểu mẫu** tab). **Expected answers and rubrics are optional**—banks work whether answers are included or omitted.
3. Inspect the live validation preview (accepted questions, duplicate ID handling, and advisory notes).
4. Confirm import. Loaded questions are immediately marked `APPROVED` and ready to draw.

See [`docs/ADDING_QUESTIONS.md`](docs/ADDING_QUESTIONS.md) for the complete schema specification.

---

## Architecture

```text
index.html      ──▶ app/app.js        ──▶ app/core.js           (pure domain logic, 1-score split, CSV/XLSX)
                                      └─▶ app/db.js             (IndexedDB atomic transactions + revision lock)
roulette.html   ──▶ app/roulette.js   ──▶ app/roulette-core.js  (non-repeating bag draw policy, rollCue sync)
projector.html  ──▶ app/projector.js  ──▶ BroadcastChannel + localStorage (same-browser, answer-free DTO only)
```

### Design System Tokens (`app/styles.css` → `app/shell.css`)

Bold Japanese editorial / manga-anime palette shared identically across Instructor Studio, One-Screen Roulette, and Student Stage Projector:

| Token | Light Mode | Dark Mode (`[data-theme="dark"]`) | Purpose |
| :--- | :--- | :--- | :--- |
| `--m-washi` | `#F7F3E8` | `#111114` | Dotted washi paper / sumi canvas |
| `--m-card` | `#FFFDF8` | `#1B1B21` | Paper card, slip & draw-deck surface |
| `--m-card-2` | `#F1ECDF` | `#232329` | Secondary paper, inputs & fact boxes |
| `--m-ink` | `#111114` | `#F7F4EC` | Ink frames, chapter ribbons & typography |
| `--m-accent` | `#D22B38` | `#D22B38` | AA vermilion fills for CTAs, solid buttons, active seals (white text 5.1:1) |
| `--m-accent-ink` | `#B0222E` | `#FF8A80` | Vermilion text/links on paper or dark cards (AA contrast); `#E63946` stays for decorative top bars |
| `--m-gold` | `#D98A1C` | `#F0B429` | Gold accents (second reel, hints, badges) |
| `--m-hard` | `#111114` | `#000000` | Hard print shadows (`--m-shadow: 5px 5px 0`) |
| `--m-num` / `--m-mono` | IBM Plex Mono (400–600) | IBM Plex Mono (400–600) | Numerals, IDs, timers, SQL & chapter tags |
| `--m-sans` | Be Vietnam Pro (400–800) | Be Vietnam Pro (400–800) | 800-weight manga poster titles & UI |

---

## Security & Fairness Invariants

> [!IMPORTANT]
> Every exam fairness rule is enforced in pure domain logic (`app/core.js`) and backed by automated tests in `tests/`—not just UI hiding.

- **Authoritative Pre-Animation Lock**: `C.drawPair()` commits inside IndexedDB **before** the first reel animation frame executes. Skipping or refreshing never alters the drawn questions.
- **Null vs. Zero Integrity**: `null` (*ungraded*) and `0` (*graded zero*) are strictly distinct across domain logic, UI badges, gradebook exports, and analytics.
- **Answer-Free Projector by Construction**: `projector.html` never imports `core.js`, `db.js`, or the question bank. `C.publicProjection()` strips `expected_key_points`, `rubric`, `common_misconceptions`, and instructor notes before broadcasting.
- **CSV Formula-Injection Defense**: `C.safeCell()` neutralizes leading `=`, `+`, `-`, `@`, and control characters (`\u0000`–`\u001F`, `\u007F`, `\u0085`), and `C.toCSV()` strips bare `CR`/`LF` inside cells.
- **Strict Content Security Policy**: Every HTML entry point and `_headers` enforces `default-src 'self'; script-src 'self'; style-src 'self'; object-src 'none'`.
- **Loopback-Only Local Server**: `server.mjs` serves the static app on `127.0.0.1` by default. The default product ships no `/api/projector-sync` relay and no client-readable TTS secret.
- **Backup v2 & Staged Updates**: JSON backups record a format version and content checksum, restore dry-runs before applying and takes a rollback snapshot, and service-worker updates wait for operator confirmation so a live exam is never swapped mid-session. See [`docs/OPERATIONS.md`](docs/OPERATIONS.md) and [`docs/OPERATOR_RUNBOOK.md`](docs/OPERATOR_RUNBOOK.md).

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
| **Security Surface** | `tests/security.test.mjs` | CSV injection neutralization, strict CSP headers, request hardening checks |
| **Student & Bank Importers** | `tests/student-import.test.mjs`, `tests/import-formats.test.mjs` | 3-column & 19-column CSV mapping, XLSX/JSON round-trip, optional answers, instructor-vs-projector separation, Editorial Broadcast Draw Sequencer & question-free `rollCue` |
| **Templates & Auto-Read** | `tests/templates.test.mjs`, `tests/autoread.test.mjs` | Sample downloads, upload wiring, TTS default OFF & projector speech synthesis |
| **Public Tree Audit** | `tools/check-public.mjs` | Ensures zero real student rosters, grades, private banks, or API keys exist in the repository (run as part of `npm run verify`) |

---

## Documentation Index

- [Operator Runbook (`docs/OPERATOR_RUNBOOK.md`)](docs/OPERATOR_RUNBOOK.md) — Prepare → Preflight → Live session → Recover → Close out
- [Operations & Security Posture (`docs/OPERATIONS.md`)](docs/OPERATIONS.md) — local-first architecture, threat model, backup v2, staged updates
- [Accessibility (`docs/ACCESSIBILITY.md`)](docs/ACCESSIBILITY.md) — WCAG 2.2 AA target, verification checklist, known gaps
- [Architecture Decisions (`docs/DECISIONS.md`)](docs/DECISIONS.md) — ADRs for sync, browser speech, storage, backup v2, and staged updates
- [Adding & Formatting Questions (`docs/ADDING_QUESTIONS.md`)](docs/ADDING_QUESTIONS.md)
- [Architecture & Data Boundaries (`docs/ARCHITECTURE.md`)](docs/ARCHITECTURE.md)
- [Privacy & Local-First Storage (`docs/PRIVACY.md`)](docs/PRIVACY.md)
- [Self-Hosting & Static Deployment (`docs/SELF_HOSTING.md`)](docs/SELF_HOSTING.md)
- [Changelog (`CHANGELOG.md`)](CHANGELOG.md)
- [Contributing Guidelines (`CONTRIBUTING.md`)](CONTRIBUTING.md)

## License

Released under the [MIT License](LICENSE).
