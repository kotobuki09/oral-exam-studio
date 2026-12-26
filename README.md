<div align="center">

<img src="icon.svg" alt="Oral Exam Studio Logo" width="76" height="76">

# Oral Exam Studio

### **Spin a question. Project it on stage. Grade in one click.**
*Quay câu hỏi ngẫu nhiên · Trình chiếu độc lập cho sinh viên · Chấm điểm 1 chạm ngay trên trình duyệt*

**English** · [Italiano](docs/README.it.md) · [Tiếng Việt](docs/README.vi.md)

<p>
  <a href="https://oral-studio.netlify.app/"><img src="https://img.shields.io/badge/Live_App-oral--studio.netlify.app-1D4ED8?style=for-the-badge&logo=netlify&logoColor=white" alt="Try Live on Netlify"></a>
  <a href="https://oral-studio.netlify.app/?demo=1"><img src="https://img.shields.io/badge/Try_Demo-Studio_Sandbox-047857?style=for-the-badge" alt="Try Studio Demo Sandbox"></a>
  <a href="https://oral-studio.netlify.app/roulette.html?demo=1"><img src="https://img.shields.io/badge/Quick_Spin-Roulette_Trial-b45309?style=for-the-badge" alt="Try One-Screen Roulette"></a>
</p>

<p>
  <a href="https://github.com/kotobuki09/oral-exam-studio/actions/workflows/ci.yml"><img src="https://github.com/kotobuki09/oral-exam-studio/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="CHANGELOG.md"><img src="https://img.shields.io/badge/version-2.1.0-2456C4.svg" alt="Version 2.1.0"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-1e293b.svg" alt="License: MIT"></a>
  <a href="#architecture"><img src="https://img.shields.io/badge/dependencies-0%20runtime-16734b.svg" alt="Runtime Dependencies: 0"></a>
  <a href="#verification--test-suite"><img src="https://img.shields.io/badge/tests-node%3Atest-171717.svg" alt="Test runner: node:test"></a>
  <a href="#security--fairness-invariants"><img src="https://img.shields.io/badge/CSP-script--src%20'self'-172033.svg" alt="CSP: Strict Self"></a>
  <a href="docs/SELF_HOSTING.md"><img src="https://img.shields.io/badge/PWA-offline--first-262626.svg" alt="PWA: Offline First"></a>
</p>

<p>
  <a href="https://oral-studio.netlify.app/"><b>Try Live App</b></a> ·
  <a href="#overview">Overview</a> ·
  <a href="#draw-demo">Draw Demo</a> ·
  <a href="#visual-tour">Visual Tour</a> ·
  <a href="#whats-new-december-2026">What's New</a> ·
  <a href="#quick-start">Quick Start</a> ·
  <a href="#keyboard-shortcuts">Shortcuts</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#security--fairness-invariants">Security</a>
</p>

<br>

<img src="docs/screenshots/social-preview.png" alt="Oral Exam Studio — the rebuilt Manga Editorial cover with native-size artwork and a hand-traced vector wordmark" width="940">

<br>
<sub><b>The rebuilt cover:</b> Native-resolution artwork that is never upscaled, a hand-traced vector wordmark, and one-click entry to every surface. Lock the A/B question pair before the draw, project an answer-free question on Screen 2, and record official grades in one click.</sub>

</div>

---

## Overview

Most university oral examinations are still run with a paper roster, a spreadsheet, a static PDF of questions, and a phone stopwatch. **Oral Exam Studio** replaces that fragile setup with a **local-first, zero-dependency examination control center** that runs entirely in the instructor's browser—requiring no user accounts, no cloud database, and no internet connection in the exam room.

| Challenge in Traditional Oral Exams | How Oral Exam Studio Solves It |
| :--- | :--- |
| **Question repeats & manual shuffling** | **Cryptographically random, non-repeating draws** (`roulette-core.js`): a shuffled bag per course, imported questions merged into the running cycle at random positions, family-uniform A/B exam pairs (`choosePair`), and a **guaranteed capacity** count (`capacity`) that never over-promises. |
| **Students peeking at instructor rubrics** | Strict architectural isolation: `projector.html` never imports `core.js`, `db.js`, or the bank—only sanitized answer-free DTOs via `publicProjection()`. Expected answers live exclusively inside instructor panels (`Chỉ giảng viên · Không hiện trên màn chiếu`). |
| **Slow multi-dropdown grading under pressure** | **1-Click Rapid Grading** (`/5` per question or `/10` combined) backed by lossless `splitQuestionScore()` distribution into `2/2/1` rubrics. |
| **Risky, hard-to-undo local data** | **Clear/reset controls with a preview of exactly what is deleted and what is preserved** for the bank, the roster, the draw history, one exam, or the whole course workspace—gathered in `Cài đặt & sao lưu`, each destructive step confirmed and logged. |
| **Broken cross-window sync in modern browsers** | Same-browser sync over `BroadcastChannel` + `localStorage` between Studio and the projector in one browser profile and origin—no network relay or server API required. |
| **Fragile exam-room Wi-Fi & lock-in** | Zero runtime npm dependencies, IndexedDB atomic transactions, offline-first Service Worker (`sw.js`), and verifiable JSON/CSV/XLSX exports (answers optional). |

### Three Synchronized Surfaces

| Surface | Entry File | Role & Capabilities |
| :--- | :--- | :--- |
| **Instructor Studio (Home)** | [`index.html`](index.html) | **Full academic control center.** Manage multi-course question banks, student rosters, exam sessions, A/B draws, **1-click `/5` & `/10` rapid grading**, collapsible `2/2/1` rubric breakdown, instructor-only expected answer panels, clear/reset controls, analytics, templates, verifiable JSON backups, and synced Light/Dark theme. |
| **One-Screen Roulette** | [`roulette.html`](roulette.html) | **Instant classroom draw.** Spin a 3-column selector (`Bài · Mức độ · Mã`) over a non-repeating shuffled bag, broadcasting question-free `rollCue` updates to Screen 2. Includes live search (`/`), cinema mode (`F`, hides instructor answers), countdown timer (`T`), browser speech read-aloud (**OFF by default**), JSON/CSV/XLSX import, reset controls for the bank, cycle, and draw history, and **Dùng thử** mode. |
| **Student Stage Projector** | [`projector.html`](projector.html) | **Answer-free classroom display with responsive light and dark themes.** Shows the three-column draw sequence, the current question, a standalone **`↻ Rút câu mẫu`** control, **`Tự động đọc: TẮT`** (default OFF), and a synced **`Giao diện: Sáng / Tối`** toggle. A direct open shows a local sample or waiting state. |

The landing cover on [`index.html`](index.html) opens first: a Manga Editorial page with native-size artwork, the studio guide, and direct entry to every surface, in both themes.

---

## Draw Demo

<div align="center">

<img src="docs/screenshots/draw.gif" alt="Oral Exam Studio — three-column classroom draw sequence" width="840">

<br>
<sub><b>Classroom draw:</b> Three columns show the lecture, topic, and question code while the draw locks. The projector keeps the question itself answer-free. <code>Space</code> skips the animation, and <code>prefers-reduced-motion</code> lands the reels instantly.</sub>

</div>

<br>

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/08-draw-sequencer-light.png" alt="Draw sequencer in the light theme"><br>
      <sub><b>Light theme</b> — Warm paper surfaces, clear draw columns, visible progress, and quiet lock controls.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/09-draw-sequencer-dark.png" alt="Draw sequencer in the dark theme"><br>
      <sub><b>Dark theme</b> — The same draw controls and question information with dark surfaces, synced theme state, and <code>Bỏ qua Space</code>.</sub>
    </td>
  </tr>
</table>

---

## Visual Tour

<div align="center">

<img src="docs/screenshots/00-cover.png" alt="The rebuilt Oral Exam Studio cover in the dark theme" width="840"><br>
<sub><b>0. Cover / Landing (<code>index.html</code>)</b> — The rebuilt Manga Editorial cover, shown here in the dark theme: sharp native-size artwork, the hand-traced vector wordmark, the favicon-mark brand lockup, and one-click entry to Studio, Roulette, and the Projector.</sub>

</div>

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/01-roulette.png" alt="One-Screen Roulette Draw"><br>
      <sub><b>1. One-Screen Roulette (<code>roulette.html</code>)</b> — Three calm draw columns, keyboard shortcuts (<code>Space</code>, <code>/</code>), a non-repeating cycle counter (<code>Còn N/80 câu trong vòng</code>), theme switcher, and question-bank search.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/02-question.png" alt="Landed Question Card with Instructor-Only Answer Panel"><br>
      <sub><b>2. Landed Question &amp; Instructor-Only Answer Panel</b> — Displays locked chips, supporting scenario, and expected key points tagged <b>Chỉ giảng viên · Không hiện trên màn chiếu</b> (hidden from the projector by construction).</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/04-studio.png" alt="Studio Overview & Readiness Checklist"><br>
      <sub><b>3. Home Studio Overview &amp; Readiness Checklist (<code>index.html#home</code>)</b> — Course and exam readiness, <b>Quay dùng thử</b> &amp; <b>Dùng thử</b> actions, class progress, and the waiting queue.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/07-exam-grading.png" alt="Live Exam Console & 1-Click Grading"><br>
      <sub><b>4. Live Exam Console &amp; 1-Click Grading (<code>index.html#exam</code>)</b> — Explicit Workflow State Machine, Experience Mode selector (<code>Tức thì · Cân bằng · Sân khấu</code>), instructor-only answer panels, and <code>/5</code> &amp; <code>/10</code> rapid grading.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/05-projector.png" alt="Answer-Free Student Projector"><br>
      <sub><b>5. Student Stage Projector (<code>projector.html</code>)</b> — Answer-free question stage with the confirmed draw summary, <code>↻ Rút câu mẫu</code>, <code>Tự động đọc: TẮT</code> (default OFF), and a synced theme toggle.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/03-question-list.png" alt="Question Bank & Coverage Inspector"><br>
      <sub><b>6. Question Bank &amp; Topic Coverage (<code>index.html#bank</code>)</b> — Group by lecture, topic, flat list, or A/B; inspect optional answer badges (<code>Có đáp án</code>); deduplicate stems; and import JSON/CSV/XLSX.</sub>
    </td>
  </tr>
</table>

<div align="center">
  <img src="docs/screenshots/06-mobile.png" alt="Mobile Responsive Landed Question View" width="300"><br>
  <sub><b>Mobile layout (<code>390×850</code>)</b> — The question card and draw information reflow for a phone or tablet without changing the classroom workflow.</sub>
</div>

---

## What's New (December 2026)

### Rebuilt Manga Editorial Cover

- **Sharp at native resolution.** Cover art is cut at native pixel size and never upscaled at 1×; `-hd` companions (Lanczos + unsharp) serve 1.5× screens exactly.
- **Hand-traced vector wordmark.** The brushed title is a true vector (`app/wordmark.js`), so it stays crisp at any zoom and follows the theme ink and vermilion.
- **Favicon-mark brand lockup.** Every page of browser chrome pairs the favicon mark with the studio name in Lora.
- **A real landing page.** Sticky cover bar, feature cards, a built-in quick guide, and direct entry to every surface—light and dark.

### Clear/Reset Controls

- **Five scoped reset actions**, gathered in **`Cài đặt & sao lưu`**: clear the question bank, clear the roster, reset the draw history, reset one exam, or wipe the course workspace.
- **Each action previews exactly what is deleted and what is preserved**—for example, clearing the roster keeps students who already have attempts, to protect recorded grades.
- **The workspace wipe types `XOA` to confirm and automatically downloads an undo backup first**; every destructive step is written to the audit log.

### Verified Random Selection

- **Cryptographically uniform draws.** Every random index comes from `crypto.getRandomValues` with rejection sampling—no modulo bias anywhere in the draw paths.
- **Non-repeating cycles that survive reloads.** The bag persists per course (`Còn N câu trong vòng`); imported questions merge into the running cycle **at random positions** (`mergeIntoBag`), never as a file-order tail.
- **Family-fair exam pairs.** `choosePair` draws family-uniform pairs and never reuses a question family inside an attempt.
- **Honest capacity.** `capacity` reports **`Cặp được bảo đảm`**—a family-level guaranteed lower bound, not an optimistic count: 0 over-reports across a 5,000-case brute-force audit.
- **Proven at runtime.** Fresh browser profiles drew different, non-sequential, repeat-free sequences; six exam students drew 12 pairwise-distinct question ids.

See [CHANGELOG.md](CHANGELOG.md) for the complete release record.

---

## What's New in v2.1.0

### Komorebi Classroom

- **One shared design source.** All four pages use the token-based [`app/styles.css`](app/styles.css). Warm washi paper, sumi ink, restrained vermilion, and generous spacing support Vietnamese classroom readability.
- **Quieter controls.** Decorative chapter labels, repeated English eyebrows, vertical tags, and speed lines were removed. Exam actions stay visible without competing with the question.
- **Original illustration in context.** The countryside illustration appears only on the empty Studio overview. The bank, exam, roulette, and projector surfaces keep attention on their content.
- **Responsive light and dark themes.** Studio, Roulette, and Projector share the same theme choice and adapt to desktop, tablet, and phone layouts.
- **Compatibility for cached pages.** The generated [`app/shell.css`](app/shell.css) is a small import for older cached HTML. New pages load `app/styles.css` directly.

### Projector Boundaries

- **Course and demo scopes.** Projector channels and stored state are scoped by course and demo mode. A payload from another scope is rejected.
- **No stale question on a direct open.** Without a live instructor token, the projector shows a local sample or waiting state. It does not restore an old student question from storage.
- **Same-browser, same-origin sync.** Studio, Roulette, and Projector communicate through scoped `BroadcastChannel` names and same-origin `localStorage`. There is no default network relay, cross-device sync, or server API.
- **Answer-free projection.** The projector receives only the allowed question DTO. It imports neither `core.js`, `db.js`, nor the question bank.

### Reliability and Recovery

- **Failed writes preserve the current selection** and do not show a success message.
- **The selected course persists** when moving between Studio and Roulette.
- **Malformed Roulette URL hashes** open a recoverable state instead of throwing.
- **Roulette backups use the protected v2 export** with a content checksum and restore verification.
- **Staged service-worker updates** keep serving the installed cache while the new worker waits for operator confirmation. The app does not swap versions during a live attempt.

### Keyboard and Dialog Semantics

- **The command palette uses combobox and listbox semantics.** The active option is identified with `aria-activedescendant` and `aria-selected`. Arrow keys, Enter, and Escape have explicit behavior.
- **Native dialogs keep keyboard focus contained** and return focus to the invoking control when closed.

---

## Try Online (Hosted Demo)

No installation required—open the hosted static app directly in any modern browser (all data stays locally in your browser's IndexedDB):

| Surface | Live URL | Purpose |
| :--- | :--- | :--- |
| **Home Studio** | <https://oral-studio.netlify.app/> | Full Instructor Studio (`Tổng quan kỳ thi`, roster, bank, exam console, 1-click grading) |
| **Studio Trial Sandbox** | <https://oral-studio.netlify.app/?demo=1> | Isolated demo workspace with synthetic students & starter bank |
| **One-Screen Roulette (Trial)** | <https://oral-studio.netlify.app/roulette.html?demo=1> | Classroom question spinner (`Space` to spin, `/` to search) |
| **Student Stage Projector** | <https://oral-studio.netlify.app/projector.html#screen-demo> | Answer-free student projection screen with light and dark themes |

---

## Quick Start (Self-Hosted)

Requires **Node.js 18+** (or Python 3.9+ via `start_server.py` for static mode). Zero external packages to install.

```bash
git clone https://github.com/kotobuki09/oral-exam-studio.git
cd oral-exam-studio
npm start
```

Open **<http://localhost:3000/>** for **Home Studio** (override port via `PORT=8080 npm start`). By default the local server binds to the loopback interface (`127.0.0.1`) only, so only this machine can reach it. Open Studio at:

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
> Projector auto-read defaults to **OFF** (`Tự động đọc: TẮT`) and uses the browser's built-in `SpeechSynthesis` voices. No server-side TTS proxy, client-readable token, or provider key is shipped.

---

## Keyboard Shortcuts

| Context | Key | Action |
| :--- | :--- | :--- |
| **Roulette (`roulette.html`)** | `Space` | Spin and draw the next non-repeating question |
| **Roulette (`roulette.html`)** | `/` | Focus the live question bank search bar |
| **Roulette (`roulette.html`)** | `F` | Toggle distraction-free **Cinema Mode** (hides instructor answers) |
| **Roulette (`roulette.html`)** | `T` | Start or toggle the 2-minute countdown timer |
| **Projector (`projector.html`)** | `Space` | Skip the active draw sequence immediately to the question card |
| **Projector (`projector.html`)** | `A` | Toggle browser-speech auto-read (**OFF** by default) |
| **Studio (`index.html`)** | `Ctrl + K` / `⌘ + K` | Open the quick command palette (jump across views & tools) |
| **Exam console (`index.html#exam`)** | `Space` | Start or pause the response timer for the current question |
| **Exam console (`index.html#exam`)** | `R` | Draw the pair, or reveal Question 2 when the pair is already locked |
| **Exam console (`index.html#exam`)** | `1` / `2` | Switch between Question 1 and Question 2 |
| **Exam console (`index.html#exam`)** | `N` | Move to the next student |
| **Draw sequence dialog** | `Esc` | Skip animation immediately without changing the committed draw |

---

## 1-Click Grading Workflow

```text
┌──────────────────────┐     ┌──────────────────────┐     ┌───────────────────────────┐
│  1. Select Student   │ ──▶ │  2. Draw & Lock Pair │ ──▶ │  3. Project Question Card  │
│  From class queue    │     │  A/B committed to IDB │     │  Answer-free on Screen 2   │
└──────────────────────┘     └──────────────────────┘     └───────────────────────────┘
                                                                            │
┌──────────────────────┐     ┌──────────────────────┐                    ▼
│  5. Complete & Next  │ ◀── │  4. Grade in 1 Click  │ ◀──────────────────┘
│  Official /10 saved  │     │  Tap /5 or combined /10│
└──────────────────────┘     └──────────────────────┘
```

1. **Select Student**: Pick the next candidate from the class roster or click **Sinh viên tiếp →**.
2. **Draw & Lock Pair**: Click **BẮT ĐẦU RÚT ĐỀ**. Both Question A and Question B are atomically selected and locked in IndexedDB **before** any animation frame runs.
3. **Project & Present**: The student reads the question on `projector.html` (or listens via the browser's speech synthesis).
4. **Grade in 1 Click**: Click a single `/5` score for each question—or click a combined `/10` score to grade the entire attempt at once. Expand **Gợi ý tiêu chí & chấm chi tiết 2/2/1** only when you want the full rubric.
5. **Finalize & Advance**: Click **Chốt điểm & sang SV tiếp →** to lock the official `/10` score and automatically queue the next ungraded student.

---

## Bring Your Own Questions

The public repository ships with an **80-question synthetic starter bank** (`data/demo-bank.json`). Load your own course bank in seconds:

1. Click **Nạp câu hỏi** on `roulette.html` or open **Ngân hàng câu hỏi → Nhập ngân hàng** in Home Studio (`index.html`).
2. Select a `.json`, `.csv`, or `.xlsx` file (ready-to-use templates are in [`templates/`](templates/) or the **Biểu mẫu** tab). **Expected answers and rubrics are optional**—banks work whether or not answers are provided.
3. Inspect the live validation preview (accepted questions, duplicate ID handling, and advisory notes).
4. Confirm import. Loaded questions are immediately marked `APPROVED` and merge into the running non-repeating cycle **at random positions**, so no import ever plays as a predictable tail run.

See [`docs/ADDING_QUESTIONS.md`](docs/ADDING_QUESTIONS.md) for the complete schema specification.

---

## Architecture

```text
index.html      ──▶ app/app.js        ──▶ app/core.js           (pure domain logic, 1-score split, CSV/XLSX)
                                     └─▶ app/wordmark.js       (generated vector wordmark)
                                     └─▶ app/db.js             (IndexedDB atomic transactions + revision lock)
roulette.html   ──▶ app/roulette.js   ──▶ app/roulette-core.js  (non-repeating bag draw policy, rollCue sync)
projector.html  ──▶ app/projector.js  ──▶ BroadcastChannel + localStorage (same-browser, answer-free DTO only)
```

### Design System

[`app/styles.css`](app/styles.css) is the canonical token-based stylesheet for Studio, Roulette, Projector, and the Studio compatibility page. The generated [`app/shell.css`](app/shell.css) only imports it for older cached HTML. [`DESIGN.md`](DESIGN.md) is the canonical design document, including the cover artwork pipeline in `tools/cover-art/`.

| Token group | Purpose |
| :--- | :--- |
| `--paper`, `--paper-raised`, `--paper-sunken` | Warm washi surfaces for the page, cards, and inset areas |
| `--ink`, `--ink-soft`, `--ink-faint` | Sumi text with softer levels for supporting information |
| `--line`, `--line-strong` | Quiet borders and control boundaries |
| `--vermilion`, `--vermilion-strong`, `--vermilion-soft` | Restrained emphasis for primary actions, links, and current states |
| `--moss`, `--gold`, `--sky` | Supporting classroom cues for confirmation, attention, and information |
| `--focus`, `--focus-ring` | Visible keyboard focus in both themes |
| `--font-sans`, `--font-mono` | Vietnamese interface text and aligned numeric readouts |
| `--space-*`, `--radius-*`, `--motion-*` | Shared spacing, shape, and restrained motion |

The same tokens drive the responsive layouts, dialogs, draw surfaces, reduced-motion behavior, forced-colors mode, and print output. [`docs/ACCESSIBILITY.md`](docs/ACCESSIBILITY.md) defines the browser support and WCAG target.

---

## Security & Fairness Invariants

> [!IMPORTANT]
> Every exam fairness rule is enforced in pure domain logic (`app/core.js`, `app/roulette-core.js`) and backed by automated tests in `tests/`—not just UI hiding.

- **Authoritative Pre-Animation Lock**: `C.drawPair()` commits inside IndexedDB **before** the first reel animation frame executes. Skipping or refreshing never alters the drawn questions.
- **Cryptographically Uniform Randomness**: every draw path uses `crypto.getRandomValues` with rejection sampling—no modulo bias. Bag shuffles, spins, and pair selection all pass χ² uniformity audits.
- **Non-Repeating Cycles, Honestly Merged**: the bag persists per course and survives reloads; imported question ids merge into the running cycle at random positions (`mergeIntoBag`), never as a file-order tail.
- **Family-Fair Exam Pairs**: `choosePair` draws family-uniform pairs, never reusing a question family inside an attempt; two students in the same session never draw the same question family when the bank can avoid it.
- **Guaranteed Capacity Only**: `capacity` counts seats by consumed families without reuse and reports **`Cặp được bảo đảm`**—a lower bound that is safe to promise students. A brute-force differential audit over 5,000 random banks found 0 over-reports.
- **Null vs. Zero Integrity**: `null` (*ungraded*) and `0` (*graded zero*) are strictly distinct across domain logic, UI badges, gradebook exports, and analytics.
- **Answer-Free Projector by Construction**: `projector.html` never imports `core.js`, `db.js`, or the question bank. `C.publicProjection()` strips `expected_key_points`, `rubric`, `common_misconceptions`, and every instructor-only field before anything is broadcast.
- **CSV Formula-Injection Defense**: `C.safeCell()` neutralizes leading `=`, `+`, `-`, `@`, and control characters (`\u0000`–`\u001F`, `\u007F`, `\u0085`), and `C.toCSV()` strips bare `CR`/`LF` inside cells.
- **Strict Content Security Policy**: Every HTML entry point and `_headers` enforces `default-src 'self'; script-src 'self'; style-src 'self'; object-src 'none'`.
- **Loopback-Only Local Server**: `server.mjs` serves the static app on `127.0.0.1` by default. The default product ships no `/api/projector-sync` relay and no client-readable TTS secret.
- **Backup v2 & Staged Updates**: JSON backups record a format version and content checksum, restore dry-runs before applying and takes a rollback snapshot, and service-worker updates wait for operator confirmation.

---

## Verification & Test Suite

Run the complete verification pipeline before deploying:

```bash
npm run verify
```

The suite currently holds **247 passing tests** across:

| Test Suite | File | What It Verifies |
| :--- | :--- | :--- |
| **Core & Draw Policy** | `tests/roulette.test.mjs` | Non-repeating bag cycle, `mergeIntoBag` random-position imports, pure draw rules, CSP-safe reel markup |
| **Grouping & Capacity** | `tests/flexible-grouping.test.mjs` | Family-uniform pairs, family-consumed guaranteed capacity, reuse-mode seats |
| **Database & Concurrency** | `tests/db.test.mjs` | Atomic transactions, optimistic locking, revision conflicts |
| **Dual-Screen & 1-Score Grading** | `tests/roadmap-phase2.test.mjs` | Heartbeat monitor, popup-blocker fallback, fullscreen sync, `splitQuestionScore` `/5` & `/10`, unconstrained Question 2 reveal |
| **Clear/Reset Controls** | `tests/clear-reset.test.mjs` | Scoped destructive actions, roster protection for graded students, workspace wipe with undo backup |
| **Security Surface** | `tests/security.test.mjs` | CSV injection neutralization, strict CSP headers, request hardening checks |
| **Student & Bank Importers** | `tests/student-import.test.mjs`, `tests/import-formats.test.mjs` | 3-column & 19-column CSV mapping, XLSX/JSON round-trip, optional answers, instructor-vs-projector separation |
| **Templates & Auto-Read** | `tests/templates.test.mjs`, `tests/autoread.test.mjs` | Sample downloads, upload wiring, TTS default OFF & projector speech synthesis |
| **Public Tree Audit** | `tools/check-public.mjs` | Ensures zero real student rosters, grades, private banks, or API keys exist in the repository (run as part of `npm run verify`) |

---

## Documentation Index

- [Operator Runbook (`docs/OPERATOR_RUNBOOK.md`)](docs/OPERATOR_RUNBOOK.md) — Prepare → Preflight → Live session → Recover → Close out
- [Operations & Security Posture (`docs/OPERATIONS.md`)](docs/OPERATIONS.md) — local-first architecture, threat model, backup v2, staged updates
- [Accessibility (`docs/ACCESSIBILITY.md`)](docs/ACCESSIBILITY.md) — WCAG 2.2 AA target, verification checklist, known gaps
- [Architecture Decisions (`docs/DECISIONS.md`)](docs/DECISIONS.md) — ADRs for sync, browser speech, storage, backup v2, and staged updates
- [Design Language (`DESIGN.md`)](DESIGN.md) — the Manga Editorial system: tokens, cover assets, and regeneration scripts
- [Adding & Formatting Questions (`docs/ADDING_QUESTIONS.md`)](docs/ADDING_QUESTIONS.md)
- [Architecture & Data Boundaries (`docs/ARCHITECTURE.md`)](docs/ARCHITECTURE.md)
- [Privacy & Local-First Storage (`docs/PRIVACY.md`)](docs/PRIVACY.md)
- [Self-Hosting & Static Deployment (`docs/SELF_HOSTING.md`)](docs/SELF_HOSTING.md)
- [Italian README (`docs/README.it.md`)](docs/README.it.md) — the same document in Italian
- [Vietnamese README (`docs/README.vi.md`)](docs/README.vi.md) — the same document in Vietnamese
- [Changelog (`CHANGELOG.md`)](CHANGELOG.md)
- [Contributing Guidelines (`CONTRIBUTING.md`)](CONTRIBUTING.md)

## License

Released under the [MIT License](LICENSE).
