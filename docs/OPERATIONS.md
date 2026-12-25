# Operations & Security Posture

This document describes how the default Oral Exam Studio deployment is operated, what its security posture is, and where its trust boundaries sit. For step-by-step exam-day instructions see [OPERATOR_RUNBOOK.md](OPERATOR_RUNBOOK.md). For the decisions behind these choices see [DECISIONS.md](DECISIONS.md).

## 1. Default architecture (what ships by default)

- **Local-first static client.** Studio (`index.html` / `studio.html`), Roulette (`roulette.html`), and the student projector (`projector.html`) are vanilla ES modules with zero runtime dependencies. All question-bank, roster, exam, and grade data lives in the instructor browser's IndexedDB. There is no application database or user account system.
- **Same-browser Studio ↔ Projector sync.** The projector receives answer-free question DTOs over `BroadcastChannel` plus `localStorage`, in the same browser profile and on the same origin. This is the only default sync transport. The former `/api/projector-sync` network relay is **removed from the default product**; the local server does not expose a projector relay endpoint.
- **Loopback-only local server.** `server.mjs` is a static file server for local use; by default it listens on the loopback interface (`127.0.0.1`) only, reachable as `http://localhost:3000/`. It is not a LAN or internet service. Publishing the app means deploying the static `dist/` output to a static host (for example Netlify), where the same local-first rules apply.
- **Browser speech by default.** Read-aloud uses the browser's built-in `SpeechSynthesis` voices. Auto-read on the projector is **OFF** by default. The default build injects **no client-readable TTS shared secret** into HTML pages and does not depend on a server-side TTS relay or provider key. Any hosted/third-party voice integration is not part of the default product and requires a separate approved design with server-held credentials.
- **Backup format v2.** Backups are explicit, instructor-controlled JSON files with a format version, a content checksum, a dry-run validation step before restore, and an automatic rollback snapshot before a restore is applied.
- **Staged service-worker updates.** A new app version installs and precaches in the background, then waits. It becomes active only when the operator confirms (a reload/update action), so a deployment cannot swap assets underneath a live exam session.
- **No telemetry.** The app does not send usage analytics or exam data anywhere by default.

### Explicitly not the default

- **Paired multi-device mode** (Studio on one machine, projector on another device, or sync across browsers/profiles/private windows) is **not** part of the default product. It requires a separate approved design covering pairing, authentication, transport, and the data-exposure boundary; it is not enabled by configuration of the default build.
- **Cross-origin embedding** of Studio and Projector is not supported for sync; keep both on the same origin and browser profile.
- **Server-side TTS proxying with a client token** is not the default and is not present in the default build.

## 2. Local-first security posture

The security model is deliberately small:

- **Data never leaves the device by default.** Question banks, rosters, grades, and exam logs stay in browser storage. Network requests are limited to same-origin static assets.
- **The projector is answer-free by construction.** `projector.html` neither imports the domain logic nor reads the bank; only the whitelisted `C.publicProjection()` DTO is broadcast. Expected key points, rubric, misconceptions, and instructor notes are stripped before transport.
- **Strict Content Security Policy.** Every HTML entry point and the deploy headers enforce `default-src 'self'; script-src 'self'; style-src 'self'; object-src 'none'` (plus `img-src`, `media-src`, `worker-src`, `base-uri`, `form-action` restrictions). No inline scripts or remote scripts are required.
- **No client-readable shared secrets.** No TTS token or provider key is stamped into HTML, JavaScript, or the manifest. Anything shipped to the browser is public by definition; secrets stay server-side and are not part of the default build.
- **Loopback default for the local server.** Binding to loopback prevents other machines on the exam-room network from reaching the static server. If an operator deliberately exposes the server on a LAN interface, that is outside the supported default and must be an explicit, documented local decision with host firewall controls.
- **Import hardening.** CSV exports neutralize formula injection (`=`, `+`, `-`, `@`, control characters, embedded CR/LF). Imported files are parsed locally in the browser; nothing is uploaded.
- **Public-tree audit.** `npm run lint` (`tools/check-public.mjs`) fails if a roster, grade file, private bank, or secret-like string appears in the repository.

## 3. Same-browser sync architecture

```text
Studio (index.html, same origin, same profile)
  │  C.publicProjection() answer-free DTO
  ├─▶ BroadcastChannel(projectorChannelName(course,mode))  ─┐
  └─▶ localStorage(projectorStateKey(course,mode))       ─┴─▶ Projector (projector.html)
                                                             no network API
```

- **Transports:** token-scoped `BroadcastChannel` plus `localStorage` for cross-window delivery within the same origin and browser profile. Channel names, storage keys, and payload scope include the course and demo/real mode. No HTTP endpoint is involved, so sync works offline.
- **Fresh-session rule:** opening the projector directly shows the waiting screen. It does not restore a previous student question from storage. The projector accepts a new answer-free DTO only from a live tab or an explicit session token in its URL.
- **Requirement:** both windows must share scheme, host, port, browser, and profile. `localhost` and `127.0.0.1` are different origins; private windows and separate profiles are isolated.
- **Failure mode:** if the projector window is closed or stale, reload only the projector and re-broadcast from Studio; Studio's IndexedDB state is authoritative. See the [operator runbook](OPERATOR_RUNBOOK.md#projector-reconnect-same-browser).
- **Why no relay:** the former `/api/projector-sync` memory relay added a network service, a token in a URL, and an unauthenticated endpoint in exchange for cross-context convenience that the default same-browser setup does not need. Removing it reduces the default attack surface and keeps exam-room operation possible without a server API (ADR-001).

## 4. Data storage, retention, and deletion

| Data | Where | Notes |
| :--- | :--- | :--- |
| Question bank, rosters, exams, draws, grades, logs | Browser IndexedDB (per origin, per browser profile) | Authoritative local store; wiped if site data is cleared |
| Settings/theme/sync state | `localStorage` (per origin) | Includes the theme choice and projector sync state; not a grade store |
| Backups | Local JSON file chosen by the instructor | Format v2 with checksum; sensitive exam data |
| Caches | Service-worker Cache Storage | App shell only, versioned; clearing it does not delete IndexedDB |
| Demo/trial workspace | Separate IndexedDB mode | Synthetic data only; never mixed with real backups |

**Retention:** define a retention period for grades and backups with the course owner (for example, until grades are officially archived). Delete exported backup copies you no longer need from downloads, shared folders, and cloud sync. Do not keep backups on shared exam-room machines after close out.

**Deletion:**

- To remove all app data from a device: open the app's browser site-data settings and clear site data for the app origin, or use the in-app workspace reset where available. This is irreversible — export a backup first if the data is still needed.
- On a shared machine, reset the dedicated exam profile after the exam and the verified backup are complete.
- Demo data can be cleared independently; it contains only synthetic students and starter questions.

## 5. Backup format v2: integrity, checksum, dry-run, rollback snapshot

- **Format version and checksum.** A v2 backup records its format version and a content checksum computed over the canonical payload. A truncated, hand-edited, or corrupted file fails validation instead of partially importing. Treat the checksum as tamper/corruption detection, not as encryption.
- **Mode isolation.** Real and demo workspaces remain separate; a backup from the wrong mode is rejected rather than merged.
- **Dry-run before restore.** Restore first validates the file (schema, version, checksum, mode) and previews what will change without modifying the workspace. Operators confirm after reviewing the preview.
- **Rollback snapshot.** Before applying a restore, the app snapshots the current workspace. If the restore is wrong or interrupted, the snapshot is used to roll back immediately, before further grading. Keep the snapshot until restored data is verified and a fresh backup is exported.
- **Operator discipline:** never disable validation, never hand-edit backup JSON to bypass a checksum mismatch, and never delete the only backup before verifying the new one.

## 6. Staged service-worker updates

- A new release installs a new service worker and precaches the new app shell into a version-keyed cache. The new worker **waits** rather than replacing the active one mid-session.
- The UI surfaces an operator-confirmed update action. Reloading/accepting activates the new cache and retires the old one; until then the previous version keeps serving the exam.
- **Rule:** no update acceptance during a live exam. Apply updates after Close out, then repeat Preflight (including the offline readiness checklist) before the next session.
- **Offline readiness** depends on the service worker precaching the current version while online once; operators should load each page before going offline.

## 7. Threat model

**Assets:** question bank and instructor answers, student rosters and names, grades and exam logs, exam integrity (fair draw), and the instructor's browser session.

| Threat | Default control | Residual risk / operator action |
| :--- | :--- | :--- |
| Student reads answers on the projector | Answer-free DTO whitelist; projector never loads bank/rubric; instructor panels hidden in cinema mode | Shoulder surfing of Studio screen; keep Studio display private |
| Student or bystander uses the shared machine | Dedicated exam browser profile; local-only data | Anyone with the unlocked profile can read IndexedDB; lock the screen, reset profile after close out |
| Network attacker on exam-room Wi-Fi | Loopback-only local server; static app needs no network; sync is in-browser | If served from a remote/static host, use HTTPS; avoid exposing `server.mjs` on LAN |
| Malicious or accidental import file | Local parsing, validation preview, formula-injection neutralization, duplicate IDs skipped | Imported question content is rendered as text; verify files before import |
| Script injection / XSS | Strict CSP, no inline scripts, static assets, no third-party runtime dependencies | A compromised static host or malicious edit to shipped JS is outside the app's control; deploy only verified builds |
| Other apps on the same origin | Origin isolation of IndexedDB/`localStorage`/`BroadcastChannel` | Do not host unrelated apps on the same origin; use a dedicated origin |
| Browser extension or malware on the exam machine | Out of scope for a browser app | Use a clean, managed exam profile; disable unnecessary extensions |
| Lost or stolen device | Local-only storage; optional backup | Full-disk encryption, screen lock, device management; backups are sensitive files |
| Losing grades to site-data clear or crash | IndexedDB persistence; backup v2; rollback snapshot | Export after every exam; never clear site data during a session |
| Storage quota exhaustion | Local-only data; export before it fills | Free disk space; migrate via verified backup/restore to a fresh profile |
| Exfiltrating via TTS relay | No client-readable shared TTS secret; no default TTS relay; browser speech is local | A separately approved hosted-voice integration would need its own threat model |
| Mid-exam version swap | Staged service-worker updates with operator confirmation | Never accept updates during an exam |
| Cross-device sync exposure | Not a default feature; explicitly out of scope | Any paired multi-device mode requires a separate approved design |

**Non-goals:** the default product does not provide multi-user authentication, server-side authorization, encryption of IndexedDB at rest, tamper-proof audit logs, or protection against a compromised operating system or browser profile.

## 8. Recovery runbook summaries

- **Projector stale or blank:** do not reload Studio; reload the projector (or reopen it from Studio) in the same browser/profile/origin; re-broadcast from Studio. See [operator runbook](OPERATOR_RUNBOOK.md#projector-reconnect-same-browser).
- **Browser reload/crash:** reopen the same URL in the same profile; Studio reloads from IndexedDB, then reopen the projector. Never clear site data as a recovery step.
- **Storage nearly full:** stop grading, export a backup immediately, free disk space, and restore into a fresh profile if needed; never clear site data to make room.
- **Bad restore:** apply the rollback snapshot immediately, re-verify bank/roster/grades, and export a fresh backup before deleting anything.
- **Corrupt backup:** dry-run fails on checksum/version; use an older verified backup or the rollback snapshot; never bypass validation.
- **Stuck update prompt:** choose Later; finish the exam; apply after Close out and re-run Preflight.

## 9. Verification and change control

- `npm test` runs the domain, security, and integration test suite.
- `npm run build` produces `dist/` and stamps the service-worker cache name from `package.json`.
- `npm run lint` audits the public tree for rosters, private banks, and secrets.
- `node tools/page-css.mjs --check` verifies `app/shell.css` contains only the compatibility import for the canonical `app/styles.css`.
- Changes to storage, backup format, sync transport, server bind defaults, speech, or service-worker update flow require an approved plan and evidence; see [DECISIONS.md](DECISIONS.md).
