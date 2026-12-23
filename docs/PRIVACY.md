# Privacy

## Where data is stored

Rosters, exams, questions, and grades are stored in IndexedDB in the instructor's browser. They are not sent to an application server by the local-first app. Studio and the projector sync within the same browser profile and origin only (`BroadcastChannel` and `localStorage`); there is no `/api/projector-sync` relay. An instructor can export a JSON backup; exported files are under the instructor's control.

Read-aloud uses the browser's built-in speech synthesis by default. No client-readable TTS token or provider key is shipped to the browser, and the default product does not call a server-side TTS proxy. The application does not use telemetry.

Backups are format v2: they include a format version and a content checksum, restore validates the file with a dry-run preview before applying anything, and a rollback snapshot is taken before a restore is applied. Protect backup files with the same care as the original data.

## Demo and real data

Demo mode at `http://localhost:3000/?demo=1` seeds synthetic data only. It is separate from real instructor data. The public repository ships a synthetic demo bank only; it never ships real rosters, grades, or a private exam bank.

## Backups and personal information

Export backups to a location with access controls appropriate for the data. Protect backup files and delete copies that are no longer needed. Do not include student names, identifiers, grades, or other personal information in public issues, pull requests, screenshots, tests, fixtures, or examples. Contributors must use synthetic data only.

## Service worker and updates

The service worker caches the app shell for offline use. A new version waits for operator-confirmed activation instead of swapping assets during a live exam. See [OPERATIONS.md](OPERATIONS.md) for the update rule and [OPERATOR_RUNBOOK.md](OPERATOR_RUNBOOK.md) for close-out deletion steps.
