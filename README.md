<div align="center">

# Oral Exam Studio

**Spin a question. Project it. Grade it.**

A local-first oral examination tool for instructors — one screen for the draw, one
answer-free screen for the student, one gradebook that never leaves the browser.

<img src="docs/screenshots/draw.gif" alt="The three-reel draw landing on a question" width="880">

[![CI](https://github.com/kotobuki09/oral-exam-studio/actions/workflows/ci.yml/badge.svg)](https://github.com/kotobuki09/oral-exam-studio/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-1d4ed8.svg)](LICENSE)
[![No dependencies](https://img.shields.io/badge/runtime%20dependencies-none-0f766e.svg)](#why-it-is-small)
[![Offline first](https://img.shields.io/badge/PWA-offline--first-6d28d9.svg)](#offline-and-installable)

</div>

---

## What it is

Most oral exams are run with a spreadsheet, a printed question list and a timer. This
replaces the spreadsheet. It runs entirely in the browser, needs no account, no database
server and no internet connection during the exam.

| Surface | What it does |
|---|---|
| `index.html` | **One-screen draw.** Spin one random question, read it, spin the next. A cycle never repeats until the bank is exhausted. |
| `studio.html` | **Full studio.** Roster, exam sessions, two-question draw (A/B), three-criterion grading in 0.25 steps, analytics, templates, JSON backup. |
| `projector.html` | **Student display.** Shows the current question and never the answers — it imports neither the bank nor the database. |

<table>
<tr>
<td width="50%"><img src="docs/screenshots/01-roulette.png" alt="Draw screen"><br><sub><b>Draw</b> — one button, no setup between questions</sub></td>
<td width="50%"><img src="docs/screenshots/04-studio.png" alt="Studio dashboard"><br><sub><b>Studio</b> — roster, progress, grading</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/screenshots/05-projector.png" alt="Projector screen"><br><sub><b>Projector</b> — answer-free student view</sub></td>
<td width="50%"><img src="docs/screenshots/06-mobile.png" alt="Mobile layout"><br><sub><b>Mobile</b> — usable on a phone</sub></td>
</tr>
</table>

## Quick start

Node.js 18 or newer. There is nothing to install.

```bash
git clone https://github.com/kotobuki09/oral-exam-studio.git
cd oral-exam-studio
npm start
```

Open <http://localhost:8765/>. To try it without touching a real workspace, use
<http://localhost:8765/?demo=1> — demo mode seeds synthetic students and questions only.

```bash
npm test        # the test suite
npm run build   # validates the demo bank, emits dist/ and importable JSON/CSV
```

The app refuses to start from `file://` because IndexedDB needs a real HTTP origin.
Any static host works; `dist/` is a complete site.

## Bring your own questions

The repository ships a synthetic 80-question demo bank. Nothing stops you from loading
your own on first run:

1. Open **Nạp câu hỏi** (Import) on the draw screen.
2. Choose a JSON, CSV or XLSX file. Samples live in [`templates/`](templates/).
3. Review the preview: accepted rows, skipped duplicate IDs, and rows that need fixing.
4. Confirm. Duplicate IDs are skipped, never silently overwritten.

The import format and every column are documented in
[docs/ADDING_QUESTIONS.md](docs/ADDING_QUESTIONS.md). A question needs an `id`, a prompt,
a lecture/topic, a group and a 2/2/1 rubric to be drawable and gradable.

Already have a spreadsheet? Export it to CSV with the same column names and import it.
Grades and rosters never enter a question file.

## Why it is small

- **No framework, no build step for the app.** Vanilla ES modules served as-is.
- **No runtime dependencies.** `package.json` has no `dependencies`; the XLSX
  reader/writer is implemented in `app/xlsx.js`.
- **No CDN and no telemetry.** A strict `script-src 'self'` CSP is set on every page.
- **Data stays local.** Rosters, grades and attempts live in the browser's IndexedDB.

That matters in an exam room: a dropped network connection cannot break the draw, and a
third-party outage cannot leak a roster.

## The draw is honest

The question is committed to IndexedDB **before** the reels move. Skipping the animation
fast-forwards the visuals, never the result. A hidden tab lands the reels on a wall-clock
watchdog, so a background tab cannot strand the draw. Under `prefers-reduced-motion` the
animation is skipped entirely.

A cycle is a shuffled bag: every question appears once, then the bag is reshuffled. The
draw policy is pure logic in `app/roulette-core.js` and is covered by tests.

## Grading without ambiguity

Three criteria (2 / 2 / 1 points) in 0.25 steps. `null` means *not graded* and is distinct
from an explicit `0`. A total is only official after **Hoàn tất** (complete); editing a
finalized score records an amendment with a reason, and the original attempt snapshot is
never rewritten.

## Offline and installable

`sw.js` precaches the shell and stamps the release version into the cache name, so a new
release always replaces the old cache. The app is installable as a PWA on desktop and
mobile. The only optional server-side piece is a TTS proxy; without it the browser's own
speech synthesis reads the question.

## Architecture

```text
index.html      → app/roulette.js   → app/roulette-core.js   (draw policy)
studio.html     → app/app.js        → app/core.js  (pure logic)  → app/db.js (IndexedDB)
projector.html  → app/projector.js  (BroadcastChannel DTO, never reads the bank or the DB)
```

`app/core.js` has no DOM and no network access: draw policy, validation, CSV, grading.
`app/db.js` is one `workspace` record with atomic read-modify-write and optimistic locking.
Full detail in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Privacy

- Real rosters, grades and attempts stay in the instructor's browser. They are not
  uploaded, synced or logged.
- The projector is answer-free by construction, not by convention.
- Demo mode is synthetic and separate from real data.
- This repository ships no student records, no grades and no private exam bank.

See [docs/PRIVACY.md](docs/PRIVACY.md).

## Development

```bash
npm test             # node --test, no test framework dependency
npm run build        # emit dist/
npm start            # serve on :8765
```

Contributions are welcome — read [CONTRIBUTING.md](CONTRIBUTING.md) first. UI changes
should come with a screenshot; behaviour changes should come with a test. Never commit
real student data, grades or a private question bank.

## Roadmap

- [x] One-screen roulette with a non-repeating bag
- [x] Full studio: roster, exams, grading, analytics, backup
- [x] Answer-free projector and dual-screen flow
- [x] JSON / CSV / XLSX import and export
- [x] Offline-first PWA
- [ ] English interface alongside the Vietnamese one
- [ ] Question-bank diff view between releases

## License

MIT — see [LICENSE](LICENSE).

The interface ships in Vietnamese, and questions can be bilingual (Vietnamese and
English). The draw, grading and data model are language-neutral.
