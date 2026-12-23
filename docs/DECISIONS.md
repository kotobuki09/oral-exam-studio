# Architecture Decisions

Short architecture decision records (ADRs) for the tenfold improvement plan. Each record states the decision, why it was made, what it costs, and what was rejected. For the operational view see [OPERATIONS.md](OPERATIONS.md); for exam-day steps see [OPERATOR_RUNBOOK.md](OPERATOR_RUNBOOK.md).

---

## ADR-001 — Remove the default projector relay instead of hardening it

**Status:** Accepted

**Context.** The projected student screen (`projector.html`) previously received answer-free question DTOs over three transports: two `BroadcastChannel` scopes, `localStorage`, and a `/api/projector-sync` `GET`/`POST` memory relay in `server.mjs`. The relay existed to bridge Chrome Third-Party Storage Partitioning when the instructor console ran inside an embedded frame. It also added a network endpoint, a token carried in the URL, a cross-context data path, and code that had to be maintained and secured — for a deployment mode (embedded preview frame) that the default classroom setup does not use.

**Decision.** The default product syncs Studio and Projector only within the same browser profile and origin, using `BroadcastChannel` plus `localStorage`. `/api/projector-sync` is removed from `server.mjs`, and the projector no longer calls it. If the projector window is lost, the operator reloads the projector window and Studio re-broadcasts.

**Consequences.**

- Smaller attack surface: no unauthenticated relay endpoint, no token in a URL, and one fewer transport to test.
- Sync still works offline because no HTTP request is involved.
- Requirement: Studio and Projector must share scheme, host, port, browser, and profile. `localhost` and `127.0.0.1` are different origins; private windows and other profiles do not receive updates.
- Cross-device or cross-browser use is explicitly **not** supported by default; a paired multi-device mode needs a separate approved design (pairing, authentication, transport, data-exposure boundary).
- Rejected alternative: hardening the relay (authenticating it, scoping tokens, rate limiting, CSP allowances). That would keep a network service and credentials in the default product to serve a non-default embedding, so it was not chosen.

---

## ADR-002 — Browser speech is the default; no shared client-readable TTS secret

**Status:** Accepted

**Context.** The repo contained an optional Netlify TTS function guarded by a shared `x-app-token` (`APP_TTS_TOKEN`) plus provider keys (`ELEVENLABS_API_KEY` or `MISTRAL_API_KEY`). Any token shipped to the browser is public, so the gate was only obscurity; and the default client did not need a server to read questions aloud on an offline exam machine.

**Decision.** Read-aloud uses the browser's built-in speech synthesis (`app/speech.js`). Projector auto-read stays **OFF** by default with explicit autoplay gating. The default build injects no TTS token or provider key into HTML/JS, and the default client does not depend on a hosted TTS proxy.

**Consequences.**

- Speech works offline; quality and available voices depend on the OS/browser and must be checked on the exam machine.
- One fewer secret to configure, rotate, or leak, and no client-visible shared token.
- A hosted, higher-quality voice would be an explicit opt-in integration requiring a separate approved design with server-held credentials and its own threat model — not configuration of the default build.
- Rejected alternative: keeping a token-gated client proxy on by default. The "token" gave no real protection once shipped to the client and contradicted the loopback/local-first posture.

---

## ADR-003 — Evidence-gated storage redesign

**Status:** Accepted

**Context.** `app/db.js` stores a whole workspace per course/mode as one `workspace` record with atomic read-modify-write and optimistic revision locking. That is simple and reliable for classroom-sized data, but every grade/exam save rewrites a large record. Rewriting storage (normalized tables, incremental writes, a different engine, or a new schema) is high-risk: a bug can corrupt or lose grades during a live exam, and existing data must migrate.

**Decision.** Do not rewrite the storage engine on assumptions. Any storage redesign must be **evidence-gated**: start with measurements from realistic workspace sizes and save paths (quota use, save latency, failure modes, browser profiling on the exam machine). Propose a change only with that evidence, a migration plan for existing IndexedDB data, a verified backup/restore path, and an approved plan. Until then, keep the current schema and harden around it (validation, backup v2, rollback snapshot, storage-full guidance).

**Consequences.**

- No risky migration in this plan; existing instructor data keeps working unchanged.
- Known limits stay visible rather than being hidden: quota exhaustion is handled operationally (export, free disk, fresh profile) instead of by an untested rewrite.
- If measurements show a real problem (e.g. save latency grows with workspace size), a redesign can be scoped with numbers instead of guesses.
- Rejected alternative: speculative normalization or swapping IndexedDB for another store now. Without evidence it trades proven behavior for unquantified risk on the most important data in the app.

---

## ADR-004 — Backup format v2 with checksum, dry-run, and rollback snapshot

**Status:** Accepted

**Context.** The v1 backup was a single JSON export. If it was truncated or edited it could fail partway through a restore, there was no way to preview what a restore would change, and applying a wrong restore overwrote the current workspace with no fast way back. That is the worst failure in an exam workflow.

**Decision.** Backups become **format v2**:

1. An explicit format version and a content checksum over the canonical payload, so a corrupted or hand-edited file fails validation instead of partially importing.
2. Mode isolation: real and demo workspaces stay separate; a backup from the wrong mode is rejected, not merged.
3. A **dry-run** validation step that checks version, schema, checksum, and mode, and previews changes before anything is written.
4. An automatic **rollback snapshot** of the current workspace taken before a restore is applied, so a wrong or interrupted restore can be undone immediately.

**Consequences.**

- Corrupted/tampered backups fail loudly; a checksum is corruption/tamper detection, not encryption.
- Restore is a two-step, reviewable operation; the rollback snapshot must be kept until the restore is verified and a new backup is exported.
- Older v1 files need a documented path (validate then migrate on restore) — never bypass validation to force an import.
- Rejected alternative: keeping v1 and adding only a confirmation prompt. A prompt does not detect corruption and does not provide a way back.

---

## ADR-005 — Operator-confirmed (staged) service-worker updates

**Status:** Accepted

**Context.** The service worker precaches the app shell for offline use. With an immediate "skip waiting" + `clients.claim()` flow, a deployment could swap assets under a live exam: an operator mid-grading could suddenly run mixed old/new files or get reloaded during a draw. Exam operation requires the version to stay put until the operator chooses to move.

**Decision.** New service-worker versions install and precache in the background and then **wait**. The UI surfaces an operator-confirmed update action; activating the new version (reloading into the new cache) is an explicit operator choice. Until then the old version keeps serving.

**Consequences.**

- No mid-exam version swap or forced reload; a deployment does not change the app under a running session.
- Operators have a rule: never accept an update during a live exam; apply after Close out, then repeat Preflight (including the offline readiness checklist).
- A stale waiting worker consumes one extra cache until accepted; close out and the next preflight should accept pending updates.
- Offline readiness still requires each page to be loaded once online under the current version, so the new cache is populated before going offline.
- Rejected alternative: `skipWaiting` + immediate claim. Convenient for deployments, unsafe for an exam in progress.
