# Privacy

## Where data is stored

Rosters, exams, questions, and grades are stored in IndexedDB in the instructor's browser. They are not sent to an application server by the local-first app. An instructor can export a JSON backup; exported files are under the instructor's control.

The optional TTS proxy is separate from browser storage and requires a token. Without that proxy, speech uses the browser's built-in speech synthesis. The application does not use telemetry.

## Demo and real data

Demo mode at `http://localhost:3000/?demo=1` seeds synthetic data only. It is separate from real instructor data. The public repository ships a synthetic demo bank only; it never ships real rosters, grades, or a private exam bank.

## Backups and personal information

Export backups to a location with access controls appropriate for the data. Protect backup files and delete copies that are no longer needed. Do not include student names, identifiers, grades, or other personal information in public issues, pull requests, screenshots, tests, fixtures, or examples. Contributors must use synthetic data only.
