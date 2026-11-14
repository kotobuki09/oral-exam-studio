# Architecture

Oral Exam Studio uses vanilla ES modules without a framework or runtime dependencies.

- `app/core.js` contains pure domain logic, including question validation and shared rules.
- `app/db.js` stores application data in IndexedDB and uses optimistic locking.
- `app/app.js` implements the full studio UI.
- `app/roulette.js` implements the one-screen question draw.
- `app/projector.js` implements the student-facing, answer-free display.
- `app/xlsx.js` reads and writes XLSX without a runtime dependency.
- `sw.js` manages the offline cache.
- `netlify/functions/tts.mjs` implements the optional token-gated TTS proxy.

The studio and roulette read question-bank data from browser storage. The projector is a separate answer-free surface: its module imports neither the question bank nor the database. Keep that data-flow boundary intact.

All instructor data stays in the browser unless the instructor exports a backup or uses the optional TTS proxy. The app has no telemetry.
