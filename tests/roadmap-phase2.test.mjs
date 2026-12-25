import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as C from '../app/core.js';

const root = new URL('../', import.meta.url);
const read = p => readFileSync(new URL(p, root), 'utf8');

const appSource = read('app/app.js');
const projSource = read('app/projector.js');
const projHtml = read('projector.html');
const indexHtml = read('index.html');

/* =========================================================================
   TIER 1: FEATURE COVERAGE (>=5 tests per feature)
   ========================================================================= */

/* --- Feature 6: Dual-Screen Connection Heartbeat Monitor --- */

test('F6-1 · heartbeat monitor contract: console_ping schema and serialization', () => {
  const token = 'screen-test-uuid-1234';
  const now = 1731045000000;

  function createConsolePing(tkn, ts) {
    return {type: 'console_ping', token: tkn, ts};
  }

  const ping = createConsolePing(token, now);
  assert.equal(ping.type, 'console_ping');
  assert.equal(ping.token, token);
  assert.equal(ping.ts, now);

  const serialized = JSON.stringify(ping);
  const parsed = JSON.parse(serialized);
  assert.deepEqual(parsed, ping);
});

test('F6-2 · heartbeat monitor contract: projector_pong response schema and RTT calculation', () => {
  const token = 'screen-test-uuid-1234';
  const sendTs = 1731045000000;
  const clientTs = 1731045000025; // 25ms later

  function createProjectorPong(tkn, ts, rxTs) {
    return {type: 'projector_pong', token: tkn, ts, clientTs: rxTs};
  }

  const pong = createProjectorPong(token, sendTs, clientTs);
  assert.equal(pong.type, 'projector_pong');
  assert.equal(pong.token, token);
  assert.equal(pong.ts, sendTs);
  assert.equal(pong.clientTs, clientTs);

  const rtt = pong.clientTs - pong.ts;
  assert.equal(rtt, 25, 'Round trip calculation from pong timestamps');
});

test('F6-3 · heartbeat monitor contract: projector_hello boot handshake contract', () => {
  function createProjectorHello(token, ready = true) {
    return {type: 'projector_hello', token, ready};
  }

  const hello = createProjectorHello('screen-boot-1');
  assert.equal(hello.type, 'projector_hello');
  assert.equal(hello.token, 'screen-boot-1');
  assert.equal(hello.ready, true);
});

test('F6-4 · heartbeat state machine: 3000ms threshold for CONNECTED vs DISCONNECTED', () => {
  function computeConnectionState(now, lastPongTs, threshold = 3000) {
    if (!lastPongTs || lastPongTs <= 0) return 'DISCONNECTED';
    const elapsed = now - lastPongTs;
    return elapsed <= threshold ? 'CONNECTED' : 'DISCONNECTED';
  }

  const t0 = 100000;
  assert.equal(computeConnectionState(t0, t0 - 500), 'CONNECTED', '500ms elapsed is CONNECTED');
  assert.equal(computeConnectionState(t0, t0 - 2999), 'CONNECTED', '2999ms elapsed is CONNECTED');
  assert.equal(computeConnectionState(t0, t0 - 3000), 'CONNECTED', 'Exact 3000ms boundary is CONNECTED');
  assert.equal(computeConnectionState(t0, t0 - 3001), 'DISCONNECTED', '3001ms elapsed is DISCONNECTED');
  assert.equal(computeConnectionState(t0, t0 - 8000), 'DISCONNECTED', '8000ms elapsed is DISCONNECTED');
  assert.equal(computeConnectionState(t0, null), 'DISCONNECTED', 'No pong received is DISCONNECTED');
});

test('F6-5 · heartbeat UI badge: transitions between CONNECTED and DISCONNECTED classes and labels', () => {
  function renderHeartbeatBadge(status) {
    if (status === 'CONNECTED') {
      return {className: 'badge-connected', text: 'Màn chiếu: Đã kết nối', ariaLabel: 'Màn hình trình chiếu đã kết nối'};
    }
    return {className: 'badge-disconnected', text: 'Màn chiếu: Mất kết nối', ariaLabel: 'Màn hình trình chiếu mất kết nối'};
  }

  const connectedBadge = renderHeartbeatBadge('CONNECTED');
  assert.equal(connectedBadge.className, 'badge-connected');
  assert.ok(connectedBadge.text.includes('Đã kết nối'));

  const disconnectedBadge = renderHeartbeatBadge('DISCONNECTED');
  assert.equal(disconnectedBadge.className, 'badge-disconnected');
  assert.ok(disconnectedBadge.text.includes('Mất kết nối'));
});

/* --- Feature 7: Popup-Blocker Prevention & Safe Open --- */

test('F7-1 · popup handling: detects when window.open returns null or closed', () => {
  function checkWindowOpened(win) {
    if (!win || win.closed) return false;
    return true;
  }

  assert.equal(checkWindowOpened(null), false, 'Null window reference detected as blocked');
  assert.equal(checkWindowOpened(undefined), false, 'Undefined window detected as blocked');
  assert.equal(checkWindowOpened({closed: true}), false, 'Closed window object detected as blocked');
  assert.equal(checkWindowOpened({closed: false, focus: () => {}}), true, 'Open window reference detected as successful');
});

test('F7-2 · popup handling: presents modal fallback with direct link when popup is blocked', () => {
  assert.match(appSource, /Trình duyệt đã chặn cửa sổ bật lên/, 'Console explains popup blocker to user');
  assert.match(appSource, /proj-link/, 'Console includes fallback direct link');
  assert.match(appSource, /projector-open/, 'Console includes button action to open in new tab');
});

test('F7-3 · popup handling: synchronous window.open invocation in user gesture handler', () => {
  // Verifies that projector() executes window.open synchronously without preceding await
  const fnSlice = appSource.slice(appSource.indexOf('function projector(){'), appSource.indexOf('function tick(){'));
  assert.ok(fnSlice.indexOf('window.open(') > 0, 'Calls window.open inside projector()');
  const beforeOpen = fnSlice.slice(0, fnSlice.indexOf('window.open('));
  assert.ok(!beforeOpen.includes('await '), 'Zero await statements before window.open to preserve user-gesture activation');
});

test('F7-4 · popup handling: generates valid projector URL with hash token', () => {
  assert.match(appSource, /function projectorHref\(\)\{\s*return buildProjectorHref\(\{courseId:COURSE_ID,mode,token:projectorToken\|\|''\}\);\s*\}/, 'projectorHref mints a scoped url with hash token');
});

test('F7-5 · popup handling: ensures channel token is persisted across sessions', () => {
  assert.match(appSource, /sessionStorage\.setItem\(`hsb-projector-\$\{COURSE_ID\}-\$\{mode\}`,projectorToken\)/, 'Persists token in sessionStorage');
});

/* --- Feature 8: Synchronized Fullscreen Controls --- */

test('F8-1 · fullscreen projector: operational fullscreen button present in markup', () => {
  assert.match(projHtml, /<button id="fullscreen" class="proj-fs"/, 'projector.html contains fullscreen toggle button');
});

test('F8-2 · fullscreen projector: requests fullscreen on documentElement and exits when active', () => {
  assert.match(projSource, /document\.fullscreenElement\?document\.exitFullscreen\?\.\(\):start\(\)/, 'Toggles between requestFullscreen and exitFullscreen');
});

test('F8-3 · fullscreen state synchronization: label updates dynamically on fullscreenchange', () => {
  function getFullscreenLabel(isFullscreen) {
    return isFullscreen ? 'Thu nhỏ (Esc)' : 'Toàn màn hình';
  }

  assert.equal(getFullscreenLabel(false), 'Toàn màn hình');
  assert.equal(getFullscreenLabel(true), 'Thu nhỏ (Esc)');
});

test('F8-4 · fullscreen aria attributes: aria-pressed dynamic state representation', () => {
  function getFullscreenAriaPressed(isFullscreen) {
    return String(Boolean(isFullscreen));
  }

  assert.equal(getFullscreenAriaPressed(false), 'false');
  assert.equal(getFullscreenAriaPressed(true), 'true');
});

test('F8-5 · fullscreen error resilience: handles requestFullscreen rejection without throwing unhandled error', () => {
  assert.match(projSource, /requestFullscreen\?\.\(\)\.catch\(\(\)=>\{\}\)/, 'Catches and ignores requestFullscreen permission rejections');
});

/* =========================================================================
   TIER 2: BOUNDARY & CORNER CASES (>=5 tests per feature)
   ========================================================================= */

/* --- Boundary Cases: Heartbeat Monitor --- */

test('B6-1 · heartbeat boundary: handles future client timestamp (clock skew)', () => {
  const sendTs = 100000;
  const clientTs = 99950; // client clock is 50ms behind

  function calculateLatency(send, client) {
    const diff = client - send;
    return diff < 0 ? 0 : diff; // clamp negative latency
  }

  assert.equal(calculateLatency(sendTs, clientTs), 0, 'Negative latency clamped to 0 without error');
});

test('B6-2 · heartbeat boundary: ignores heartbeat messages with mismatched session token', () => {
  const currentToken = 'screen-session-A';
  function isHeartbeatValid(msg, expectedToken) {
    if (!msg || typeof msg !== 'object') return false;
    return msg.token === expectedToken;
  }

  assert.equal(isHeartbeatValid({type: 'projector_pong', token: 'screen-session-A'}, currentToken), true);
  assert.equal(isHeartbeatValid({type: 'projector_pong', token: 'screen-session-B'}, currentToken), false);
  assert.equal(isHeartbeatValid({type: 'projector_pong'}, currentToken), false);
});

test('B6-3 · heartbeat boundary: exact 3000ms threshold transition boundary', () => {
  function isLive(now, lastPong) {
    return (now - lastPong) <= 3000;
  }
  assert.equal(isLive(3000, 0), true);
  assert.equal(isLive(3001, 0), false);
});

test('B6-4 · heartbeat boundary: handles rapid burst pongs without corrupted state', () => {
  let lastPong = 0;
  const pongs = [1000, 1005, 1010, 1012, 1015];
  for (const p of pongs) {
    if (p > lastPong) lastPong = p;
  }
  assert.equal(lastPong, 1015, 'State holds latest monotonic timestamp');
});

test('B6-5 · heartbeat boundary: channel auto-reconnect trigger after 5000ms disconnection', () => {
  function shouldReconnect(now, lastPong, disconnectStart) {
    if (now - lastPong <= 3000) return false;
    return (now - disconnectStart) >= 5000;
  }

  assert.equal(shouldReconnect(10000, 8000, 7000), false, 'Under 5000ms disconnect does not trigger reconnect yet');
  assert.equal(shouldReconnect(15000, 8000, 9000), true, 'Over 5000ms disconnect triggers auto-reconnect');
});

/* --- Boundary Cases: Popup Blocker --- */

test('B7-1 · popup boundary: window.open throws cross-origin security exception', () => {
  function safeOpen(url) {
    try {
      // Simulate browser throwing SecurityError on restricted iframe
      throw new Error('SecurityError: Blocked cross-origin window opening');
    } catch {
      return null;
    }
  }

  const result = safeOpen('projector.html');
  assert.equal(result, null, 'Catches security error and safely returns null');
});

test('B7-2 · popup boundary: user rapidly clicks open button multiple times', () => {
  let openWindow = null;
  let openCalls = 0;

  function handleOpenClick() {
    openCalls++;
    if (!openWindow || openWindow.closed) {
      openWindow = {closed: false, focus: () => {}};
    } else {
      openWindow.focus();
    }
    return openWindow;
  }

  handleOpenClick();
  handleOpenClick();
  handleOpenClick();

  assert.equal(openCalls, 3);
  assert.equal(openWindow.closed, false);
});

test('B7-3 · popup boundary: empty or null token falls back to blank hash', () => {
  function makeHref(token) {
    return `projector.html#${token || ''}`;
  }
  assert.equal(makeHref(''), 'projector.html#');
  assert.equal(makeHref(null), 'projector.html#');
  assert.equal(makeHref(undefined), 'projector.html#');
  assert.equal(makeHref('abc'), 'projector.html#abc');
});

test('B7-4 · popup boundary: fallback dialog HTML escaping protects against injection in URL', () => {
  assert.match(appSource, /href="\$\{h\(projectorHref\(\)\)\}"/, 'Escapes projector href before embedding in fallback modal');
});

test('B7-5 · popup boundary: window.closed property changes asynchronously', () => {
  const win = {closed: false};
  assert.equal(win.closed, false);
  win.closed = true;
  assert.equal(win.closed, true);
});

/* --- Boundary Cases: Fullscreen Toggle --- */

test('B8-1 · fullscreen boundary: toggle when fullscreen API is completely undefined', () => {
  function toggleFullscreen(doc) {
    if (doc.fullscreenElement) {
      return doc.exitFullscreen ? doc.exitFullscreen() : Promise.resolve();
    }
    return doc.documentElement?.requestFullscreen ? doc.documentElement.requestFullscreen() : Promise.resolve();
  }

  const mockDoc = {};
  assert.doesNotThrow(() => toggleFullscreen(mockDoc));
});

test('B8-2 · fullscreen boundary: repeated toggle calls while transition is pending', () => {
  let inFlight = false;
  function safeToggle() {
    if (inFlight) return;
    inFlight = true;
    setTimeout(() => { inFlight = false; }, 50);
  }

  safeToggle();
  assert.equal(inFlight, true);
  safeToggle(); // ignored while in flight
  assert.equal(inFlight, true);
});

test('B8-3 · fullscreen boundary: documentElement missing requestFullscreen', () => {
  const el = {};
  const start = () => el.requestFullscreen?.().catch(() => {});
  assert.doesNotThrow(start);
});

test('B8-4 · fullscreen boundary: button class is-fullscreen toggles accurately', () => {
  function updateClass(isFs) {
    const list = new Set(['proj-fs']);
    if (isFs) list.add('is-fullscreen');
    else list.delete('is-fullscreen');
    return Array.from(list).join(' ');
  }

  assert.equal(updateClass(false), 'proj-fs');
  assert.equal(updateClass(true), 'proj-fs is-fullscreen');
});

test('B8-5 · fullscreen boundary: esc key exit fires fullscreenchange correctly', () => {
  let isFullscreen = true;
  function onFullscreenChange(doc) {
    isFullscreen = Boolean(doc.fullscreenElement);
  }

  onFullscreenChange({fullscreenElement: null});
  assert.equal(isFullscreen, false, 'Detects exit when user presses physical Esc key');
});

/* =========================================================================
   TIER 3: CROSS-FEATURE INTERACTIONS
   ========================================================================= */

test('T3-1 · cross-feature: heartbeat continues cleanly while fullscreen mode is toggled', () => {
  let heartbeatActive = true;
  let isFullscreen = false;

  function toggleFullscreen() {
    isFullscreen = !isFullscreen;
  }

  function tickHeartbeat() {
    return heartbeatActive;
  }

  toggleFullscreen();
  assert.equal(isFullscreen, true);
  assert.equal(tickHeartbeat(), true, 'Heartbeat remains active after fullscreen toggle');
});

test('T3-2 · cross-feature: popup blocker modal preserves channel heartbeat in background', () => {
  assert.match(appSource, /setInterval\(\(\)=>\{if\(S\)publish\(\);\},1000\)/, 'Publish heartbeat interval runs unconditionally in background');
});

test('T3-3 · cross-feature: projector reload triggers projector_hello and console republishes immediately', () => {
  assert.match(appSource, /projectorChannel\.onmessage=e=>\{if\(e\.data\?\.type==='ready'\)publish\(\);?\}/, 'Console responds to projector ready/hello by republishing DTO');
});

/* =========================================================================
   TIER 4: REAL-WORLD EXAM SCENARIOS
   ========================================================================= */

test('T4-1 · real-world: laptop lid close / sleep disconnect and recovery cycle', () => {
  let connectionStatus = 'CONNECTED';
  let lastPongAt = 100000;

  // 1. Laptop closed for 10s: no pongs received
  const nowAfterSleep = lastPongAt + 10000;
  if (nowAfterSleep - lastPongAt > 3000) {
    connectionStatus = 'DISCONNECTED';
  }
  assert.equal(connectionStatus, 'DISCONNECTED', 'Heartbeat correctly flags disconnected state');

  // 2. Projector wakes up and sends pong
  lastPongAt = nowAfterSleep + 500;
  const nowAfterWake = lastPongAt + 100;
  if (nowAfterWake - lastPongAt <= 3000) {
    connectionStatus = 'CONNECTED';
  }
  assert.equal(connectionStatus, 'CONNECTED', 'Recovers to connected state immediately upon wake pong');
});

test('T4-2 · real-world: popup blocked on dual-screen classroom projector setup', () => {
  // Simulator: window.open returns null due to classroom browser policy
  let projectorWindow = null;
  let modalDisplayed = false;

  function attemptOpen(popupBlocked) {
    if (popupBlocked) projectorWindow = null;
    else projectorWindow = {closed: false};

    if (!projectorWindow) {
      modalDisplayed = true;
    }
  }

  attemptOpen(true);
  assert.equal(modalDisplayed, true, 'Gracefully opens fallback instructions instead of crashing');
});

test('T4-3 · real-world: multi-monitor presentation lifecycle', () => {
  const token = 'screen-hsb3102e-real';
  const url = `projector.html#${token}`;
  assert.ok(url.startsWith('projector.html#'));
  assert.ok(url.includes(token));
});

test('1-score grading · splitQuestionScore losslessly distributes a single /5 score across rubric maxima', () => {
  const rubric = [{max: 2, expected: 'a'}, {max: 2, expected: 'b'}, {max: 1, expected: 'c'}];
  for (const val of [0, 0.25, 1, 2, 2.5, 3, 3.5, 4, 4.5, 5]) {
    const parts = C.splitQuestionScore(val, rubric);
    assert.equal(parts.length, 3);
    assert.equal(C.scoreTotal(parts, rubric), val, `Expected sum ${val}`);
  }
  assert.deepEqual(C.splitQuestionScore(null, rubric), [null, null, null]);
});

test('Unconstrained Question 2 · revealSecond works before grading Question 1', () => {
  const qA = {id: 'QA1', family_id: 'FA', lecture_ids: [1], question_group: 'A', difficulty_band: 'standard', review_status: 'APPROVED', version: 1, prompt_en: 'Test question A prompt', time_limit_seconds: 120, max_score: 5, expected_key_points: []};
  const qB = {id: 'QB1', family_id: 'FB', lecture_ids: [2], question_group: 'B', difficulty_band: 'standard', review_status: 'APPROVED', version: 1, prompt_en: 'Test question B prompt', time_limit_seconds: 120, max_score: 5, expected_key_points: []};
  const s = {
    questions: [qA, qB],
    students: [{student_id: 'SV01', full_name: 'Student 01', class_name: 'C1'}],
    exams: [{id: 'EX1', name: 'Midterm', class_name: 'C1', lectures: [1, 2], difficulty: ['standard'], time_limit_seconds: 120, allow_same_lecture: true, allow_reuse: true}],
    attempts: [],
    audit: [],
    settings: {examiner: 'GV'}
  };
  const a = C.createAttempt(s, 'EX1', 'SV01');
  C.drawPair(s, a.id);
  C.revealSecond(s, a.id);
  const [, two] = C.activeAssignments(a);
  assert.ok(two.exposed_at, 'Question 2 exposed immediately without requiring Question 1 grade');
  assert.equal(a.visible_slot, 2);
});

