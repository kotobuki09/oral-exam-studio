# Operator Runbook

This runbook is for the instructor or exam-room operator running an oral exam with Oral Exam Studio. It covers the default local-first setup: one browser on one machine, Studio and the student projector in the same browser profile, browser speech, and no network relay.

Related documents: [Operations](OPERATIONS.md) · [Accessibility](ACCESSIBILITY.md) · [Decisions](DECISIONS.md) · [Self-hosting](SELF_HOSTING.md)

## 0. Before the day (Prepare)

- [ ] Use a dedicated browser profile for exams (not your personal profile) on the exam-room machine. Keep it free of unrelated extensions and sites.
- [ ] Install/update Node.js if you run the local server (`node server.mjs` or `npm start`). The default server only listens on the loopback interface (`127.0.0.1`), so only this machine can reach it.
- [ ] Load the question bank for each course and run the importer preview. Confirm duplicates are skipped and no validation errors remain.
- [ ] Import or paste the class roster. Spot-check a few rows against the official list.
- [ ] Create the exam session, choose the experience mode, and draw once in **demo / trial mode** to exercise the full flow without touching real grades.
- [ ] Decide how you will run the student projector: it must be **the same browser profile and the same origin** as Studio (for example Studio at `http://localhost:3000/` and Projector at `http://localhost:3000/projector.html`). Cross-browser, cross-profile, private-window, and cross-device sync is **not** supported by default.
- [ ] Confirm browser speech works on the exam machine (Settings → system speech voices, or a quick read-aloud in the app). Auto-read on the projector stays **OFF** by default; enable it only if you need it.
- [ ] Check available disk space and browser storage quota. Export a fresh backup and keep it outside the browser (see [Backup and restore](#3-backup-and-restore)).

## 1. Preflight (15–30 minutes before the exam)

- [ ] Start the local server from the repository root: `npm start` (default `http://localhost:3000/`, override with `PORT`). Keep the terminal open; closing it stops the server.
- [ ] Open Studio in the exam browser profile. Verify the pre-flight readiness strip: course, bank, roster, session, **backup freshness (≤ 7 days)**, and projector. The local server binds to loopback (`127.0.0.1`) by default.
- [ ] In **Settings & backup**, use **Check storage** to review browser quota/persistence diagnostics, then export a fresh v2 backup. Store it outside the browser and confirm it downloaded successfully.
- [ ] Open the Projector (`projector.html`) from Studio's projector action, or open the same URL in a second window/tab of the **same browser**. Put the projector window on the external display.
- [ ] Restore or confirm the projector window layout: full-screen (`F11` / fullscreen control), theme light or dark, zoom at 100%.
- [ ] Draw a test question and confirm the student projector updates. Confirm the projector card shows the question **without** expected answers or rubric.
- [ ] Confirm grades save: enter a test score in demo mode (or a draft session) and verify it appears in the gradebook.
- [ ] **Offline readiness checklist** (needed if internet access in the room is unreliable):
  - [ ] Load Studio, Roulette, and Projector once while online so the service worker can cache the app shell.
  - [ ] Open each page once after loading; do not rely on a cold first load in the exam room.
  - [ ] Disconnect the network (or disable Wi-Fi) and reload Studio and Projector. Both must open and draw a question from the local host/cache.
  - [ ] Confirm the question bank, roster, and existing grades are present offline (all data is in browser IndexedDB).
  - [ ] Confirm you can export a backup while offline (it is a local file download).
  - [ ] Confirm browser speech works offline (browser/OS voices are local; no server is required).
  - [ ] Reconnect the network if you use it. Never rely on a network-only feature during the exam.
- [ ] Close every other tab/window that shares the same origin and could steal focus, and stop screen-sharing/recording if not required.
- [ ] Write down the exact URLs (Studio and Projector) and the browser profile you are using.

> **Update-during-exam rule:** Never accept a "new version available" / service-worker update prompt, and never reload the app for an update, during a live exam session. Updates are staged and require operator confirmation. If an update appears mid-session, choose **Later**/dismiss it and apply it only after the last student has finished and the backup is exported. If you must update between sessions, do it after Close out, then repeat the full Preflight.

## 2. Live session

- [ ] Select the next student from the queue in Studio.
- [ ] Draw the A/B pair. The pair is committed to IndexedDB **before** the draw animation starts, so a refresh or a skipped animation never changes the drawn questions.
- [ ] Project the question on the second screen. The projector receives only the answer-free question card; instructor answers stay in Studio and are hidden in Roulette cinema mode.
- [ ] Use 1-click `/5` and `/10` grading (or expand the `2/2/1` rubric drawer only when you need criterion-level adjustments).
- [ ] Finalize the attempt and advance to the next student. Keep Studio open; it is the authoritative control surface.
- [ ] If a question is unclear, use the projector's new-question trigger only when the exam rules allow a redraw; the redraw is still committed by Studio.
- [ ] Keep an eye on the projector window. If it stops updating, follow [Projector reconnect](#projector-reconnect-same-browser) below rather than closing Studio.

### Projector reconnect (same browser)

The default sync between Studio and the projector uses the same-origin `BroadcastChannel` and `localStorage`. It works across windows/tabs of the same browser profile on the same origin, and nowhere else.

If the projector freezes, shows the wrong question, or a projector window was closed:

1. **Do not close or reload Studio.** Its IndexedDB state and the current draw are authoritative.
2. Bring the projector window to the front and reload it (`F5` / `Ctrl+R` / `⌘+R`), or open a new projector window from Studio's projector action.
3. Make sure the new window is the **same browser, same profile, same origin** (for example both `http://localhost:3000/...`, not one `localhost` and one `127.0.0.1`).
4. If the card stays blank, move focus to Studio and trigger a harmless state change (for example re-select the current student or press the projector/redraw control) so Studio re-broadcasts the current answer-free state. If the pair must be redrawn, use Studio; never edit state directly on the projector.
5. If the projector window was opened in a different browser, a private window, another profile, or another device, sync will not work: close it and reopen it in the exam browser profile. Paired multi-device mode is not part of the default product.
6. Confirm the projected card shows the expected student/question and no instructor answers.

If both windows are lost (browser crash or accidental reload):

1. Reopen the exam browser profile and start the local server again if it stopped.
2. Open Studio at the same URL. Grades and the current exam state are still in IndexedDB.
3. Open the projector from Studio, verify the current student and last committed draw, and continue.
4. Do not clear site data, reset the browser profile, or choose "restore" unless the data is genuinely missing or corrupted and you have a verified backup.

## 3. Backup and restore

**Export a backup:**

1. Open **Sao lưu & cấu hình** (Backup & settings) in Studio.
2. Export the full backup for the **real** workspace (and separately for demo/trial if you need it). Demo and real backups cannot be mixed.
3. The backup is now **format v2**: it carries an explicit format version and a content checksum, plus the workspace payload. Treat it as sensitive exam data.
4. Save the file outside the browser downloads folder if the machine is shared, and verify the file size is non-zero. Keep the last good backup from before the exam as your rollback point.

**Restore a backup:**

1. Export a fresh backup of the current workspace first. Restore is destructive: it replaces the current workspace for that mode.
2. Open the restore flow (**Sao lưu & cấu hình → Khôi phục**).
3. Select the backup file. The app runs a **dry-run**: it validates the format version, checks the checksum, rejects demo/real mixing, and previews what will change. If validation fails, stop — do not try to hand-edit the file to bypass the checksum.
4. Before applying, the app takes a **rollback snapshot** of the current workspace so a wrong or interrupted restore can be undone.
5. Confirm the preview matches the backup you intended, then apply the restore. Re-open Studio views to verify bank, roster, and grades.
6. If the result is wrong, use the rollback snapshot immediately (before doing further grading). Only delete the rollback snapshot after you have verified the restored data and exported a fresh backup.

**If you must recover without a valid backup:** stop grading, do not clear site data, and contact the technical owner. Do not attempt manual IndexedDB edits on a live exam machine.

## 4. Recover

### If the app reloads or crashes

- **Reloaded by accident during the exam:** reopen the same URL in the same browser profile. Studio reloads from IndexedDB; the last committed draw, grades, and roster are intact. Reopen the projector and follow [Projector reconnect](#projector-reconnect-same-browser). Check the current student before grading the next answer.
- **Browser crashed / machine restarted:** restart the server (`npm start`) if needed, reopen the same browser profile and URLs, and verify data. Browser profiles normally keep IndexedDB across restarts; clearing data or using a guest/private window does not.
- **Service worker update prompt appeared:** choose Later. Do not reload for an update during the session; the old version keeps working from its cached assets. Apply the update at Close out.
- **A save fails with an error toast:** stop the action, note the message, and check storage (below). Do not keep clicking save repeatedly without checking.

### If storage is nearly full

Browser storage quota exhaustion can block grade saves or backups. Symptoms: repeated save errors, failing imports, or a browser warning about site data.

1. Stop grading and export a backup immediately (the export file is a normal download; if the download itself fails, free disk space first).
2. Free **disk** space on the machine (downloads folder, temp files, old screenshots) — this usually restores browser quota without touching site data.
3. Do **not** clear the site's browsing data ("Cookies and site data") to make room: that deletes the IndexedDB workspace, roster, and grades. Clearing only cached images/files is safe but usually not enough.
4. If the workspace is too large to keep in the current profile, finish the backup, open a fresh exam browser profile, start the app, and restore the verified backup there. Verify grades before continuing.
5. Record what happened in the session notes.

### Recovery runbook summary

| Situation | First action | Do not |
| :--- | :--- | :--- |
| Projector blank or stale | Reload only the projector; confirm same browser/profile/origin; re-broadcast from Studio | Close or reload Studio; open the projector in another browser/device |
| App reloads/crashes | Reopen same URL/profile; reopen projector; verify current student and grades | Clear site data; start a new profile mid-session |
| Storage nearly full | Export backup; free disk space | Delete site data/IndexedDB |
| Bad or wrong restore | Apply the rollback snapshot immediately; re-verify; export fresh backup | Hand-edit backup JSON or IndexedDB |
| Update prompt during exam | Dismiss / choose Later | Accept update, reload, or quit the app for an update |
| Corrupted backup fails dry-run | Stop; use an older verified backup or the rollback snapshot | Disable checksum validation or edit the file |

## 5. Close out

- [ ] Finish or void remaining attempts according to exam rules; record incomplete cases in session notes.
- [ ] Export the final **v2 backup** for each real course used, after the last grade is saved. Verify the file downloads completely and save it to the approved location.
- [ ] Optionally export the gradebook/CSV needed by the administration office; these exports are separate from the full backup.
- [ ] Confirm no demo/trial data was mixed into the real workspace (and do not restore demo backups into real mode).
- [ ] Apply any staged service-worker update now that grading is finished: reload Studio, accept the update, and verify the new version opens and reads the data. Do not apply updates during an exam.
- [ ] On a shared exam machine: after confirming the backup is safely stored, clear the browser profile's site data for the app origin (or use a dedicated profile you reset) so the next operator starts clean. Never clear data before a verified backup exists.
- [ ] Delete obsolete local copies/backups according to your retention rules. Keep only the copies you are required to retain, in an access-controlled location.
- [ ] Stop the local server (close the terminal) if you started it for the exam.
- [ ] Record the browser/profile used, the app version, the backup file name, any recovery actions taken, and any accessibility issues encountered.

---

*This runbook assumes the default architecture: same-browser Studio/Projector sync, browser speech, a loopback-only local server, no `/api/projector-sync` relay, and no client-readable TTS secret. See [Operations](OPERATIONS.md) and [Decisions](DECISIONS.md).*
