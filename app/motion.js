/* Oral Exam Studio — Studio-only motion layer (progressive enhancement).
 *
 * Nothing in the Studio depends on this file running. The contract is
 * default-visible: CSS never hides [data-reveal]; only the reveal animation
 * itself starts at opacity 0 and always ends by restoring the element's own
 * inline styles. Every entry point is guarded so a missing API, a failed
 * import or prefers-reduced-motion leaves the page untouched and visible.
 *
 *  - Lenis (vendored ESM, app/vendor/lenis.js): smooth wheel scrolling for the
 *    Studio shell, paused while a dialog, the casino overlay or a hidden tab
 *    owns the screen. Inner scrollers opt out with data-lenis-prevent.
 *  - [data-reveal] panel reveal: Motion's animate() when the vendored Motion
 *    bundle is available, Web Animations API otherwise. Same-view re-renders
 *    never replay because revealed keys are remembered per location.hash.
 */

const REDUCE_QUERY = '(prefers-reduced-motion: reduce)';
const REVEAL_DURATION_MS = 560;
const REVEAL_EASE = 'cubic-bezier(0.16, 1, 0.3, 1)';
const REVEAL_EASE_POINTS = [0.16, 1, 0.3, 1];
const REVEAL_CLIP_FROM = 'inset(0 0 100% 0)';
const REVEAL_CLIP_TO = 'inset(0 0 0% 0)';
const REVEAL_SHIFT_FROM = 'translateY(16px)';
const REVEAL_SHIFT_TO = 'translateY(0px)';
const STAGGER_MS = 70;
const STAGGER_CAP = 6;
const MAX_REVEAL_KEYS = 400;
const REVEAL_SELECTOR = '[data-reveal]';
const GROUP_SELECTOR = '[data-reveal-group]';
const SKIP_REVEAL_SELECTOR = 'dialog, [role="dialog"], .c9-overlay, table, tr, input, textarea, select, button, option, [contenteditable="true"]';
const LENIS_PREVENT_SELECTOR = '.sidebar, .tablewrap, .importerrors, dialog .modalbody, .c9-overlay, .c9-ticket-content';
const LENIS_OPTIONS = { autoRaf: true, lerp: 0.1, smoothWheel: true, syncTouch: false };

const state = {
  started: false,
  active: false,
  reduced: false,
  motion: null,
  lenis: null,
  lenisLoading: false,
  lenisPaused: false,
  observers: [],
  revealed: new Set(),
  running: new WeakSet(),
  scanQueued: false,
  preventQueued: false,
  mq: null
};

const defer = typeof queueMicrotask === 'function' ? queueMicrotask : fn => Promise.resolve().then(fn);

function safe(fn) {
  try { return fn(); } catch { return undefined; }
}

/* ------------------------------------------------------------------ boot --- */

function start() {
  if (state.started) return;
  state.started = true;
  state.mq = typeof window.matchMedia === 'function' ? window.matchMedia(REDUCE_QUERY) : null;
  state.reduced = Boolean(state.mq && state.mq.matches);
  if (state.mq) {
    if (typeof state.mq.addEventListener === 'function') state.mq.addEventListener('change', onReducedChange);
    else if (typeof state.mq.addListener === 'function') state.mq.addListener(onReducedChange);
  }
  window.addEventListener('pagehide', onPageHide);
  window.addEventListener('pageshow', onPageShow);
  if (!state.reduced) init();
}

function onReducedChange() {
  const reduced = Boolean(state.mq && state.mq.matches);
  if (reduced === state.reduced) return;
  state.reduced = reduced;
  if (reduced) teardown();
  else init();
}

function onPageHide() {
  teardown();
}

function onPageShow(event) {
  if (event && event.persisted && !state.reduced) init();
}

function init() {
  if (state.active || state.reduced) return;
  const app = document.getElementById('app');
  if (!app) return; /* Studio pages only: roulette/projector never smooth-scroll here. */
  state.active = true;

  /* Resolve Motion in the background; reveals use WAAPI until it is ready. */
  import('./vendor/motion.js')
    .then(mod => {
      if (state.active && mod && typeof mod.animate === 'function') state.motion = mod;
      return state.motion;
    })
    .catch(() => null);

  const appObserver = new MutationObserver(records => {
    for (const record of records) {
      for (const node of record.addedNodes || []) {
        if (node.nodeType !== 1) continue;
        if ((node.matches && node.matches(REVEAL_SELECTOR)) || (node.querySelector && node.querySelector(REVEAL_SELECTOR))) {
          scheduleScan();
          return;
        }
      }
    }
  });
  safe(() => {
    appObserver.observe(app, { childList: true, subtree: true });
    state.observers.push(appObserver);
  });

  window.addEventListener('hashchange', onHashChange);
  safe(scanReveals);
  initLenis();
  safe(() => document.documentElement.classList.add('is-motion-ready'));
}

function teardown() {
  if (!state.active && !state.lenis) return;
  state.active = false;
  state.lenisLoading = false;
  for (const observer of state.observers) safe(() => observer.disconnect());
  state.observers.length = 0;
  document.removeEventListener('visibilitychange', syncLenisPaused);
  window.removeEventListener('hashchange', onHashChange);
  const lenis = state.lenis;
  state.lenis = null;
  state.lenisPaused = false;
  if (lenis) safe(() => lenis.destroy());
  if ('__oralLenis' in window) safe(() => { delete window.__oralLenis; });
  state.motion = null;
  safe(() => document.documentElement.classList.remove('is-motion-ready'));
}

/* ------------------------------------------------------------- reveal ----- */

function onHashChange() {
  scheduleScan();
}

function scheduleScan() {
  if (state.scanQueued) return;
  state.scanQueued = true;
  /* Microtask debounce: coalesces the mutation burst of one render pass and
   * still starts before the next paint, so a new panel never flashes visible. */
  defer(() => {
    state.scanQueued = false;
    if (state.active) safe(scanReveals);
  });
}

function scanReveals() {
  const app = document.getElementById('app');
  if (!app) return;
  const nodes = app.querySelectorAll(REVEAL_SELECTOR);
  if (!nodes.length) return;
  const view = location.hash || '';
  for (let i = 0; i < nodes.length; i++) {
    const el = nodes[i];
    if (!(el instanceof HTMLElement)) continue;
    if (state.running.has(el)) continue;
    if (el.closest(SKIP_REVEAL_SELECTOR)) continue;
    /* A nested [data-reveal] rides inside its parent's reveal instead of double-hiding. */
    const parentReveal = el.parentElement && el.parentElement.closest(REVEAL_SELECTOR);
    if (parentReveal && app.contains(parentReveal)) continue;
    const key = view + '|' + (el.dataset.revealKey || ('i' + i));
    if (state.revealed.has(key)) continue;
    animateReveal(el, revealDelay(el), key);
  }
  while (state.revealed.size > MAX_REVEAL_KEYS) {
    state.revealed.delete(state.revealed.values().next().value);
  }
}

function revealDelay(el) {
  const group = el.parentElement && el.parentElement.closest(GROUP_SELECTOR);
  if (!group || group !== el.parentElement) return 0;
  let index = 0;
  for (const child of group.children) {
    if (child === el) return Math.min(index, STAGGER_CAP) * STAGGER_MS;
    if (child.matches && child.matches(REVEAL_SELECTOR)) index++;
  }
  return 0;
}

function revealKeyframes() {
  return {
    clipPath: [REVEAL_CLIP_FROM, REVEAL_CLIP_TO],
    opacity: [0, 1],
    transform: [REVEAL_SHIFT_FROM, REVEAL_SHIFT_TO]
  };
}

function animateReveal(el, delayMs, key) {
  state.revealed.add(key);
  if (typeof el.animate !== 'function') return; /* No WAAPI: leave the panel visible as-is. */
  state.running.add(el);
  const prior = {
    clipPath: el.style.clipPath,
    opacity: el.style.opacity,
    transform: el.style.transform,
    willChange: el.style.willChange
  };
  let settled = false;
  let safetyTimer = 0;
  let controls = null;
  let animation = null;
  const finish = () => {
    if (settled) return;
    settled = true;
    if (safetyTimer) clearTimeout(safetyTimer);
    state.running.delete(el);
    safe(() => {
      /* Restore the element's own inline styles so CSS hover/transform rules stay in charge. */
      el.style.clipPath = prior.clipPath;
      el.style.opacity = prior.opacity;
      el.style.transform = prior.transform;
      el.style.willChange = prior.willChange;
    });
  };
  /* A stuck animation must never leave a panel hidden. */
  const armSafety = () => {
    safetyTimer = setTimeout(() => {
      if (controls && typeof controls.stop === 'function') safe(() => controls.stop());
      if (animation && typeof animation.cancel === 'function') safe(() => animation.cancel());
      finish();
    }, delayMs + REVEAL_DURATION_MS + 1200);
  };
  safe(() => { el.style.willChange = 'opacity, clip-path, transform'; });

  const motion = state.motion;
  if (motion && typeof motion.animate === 'function') {
    try {
      controls = motion.animate(el, revealKeyframes(), {
        duration: REVEAL_DURATION_MS / 1000,
        delay: delayMs / 1000,
        ease: REVEAL_EASE_POINTS
      });
      const done = controls && (controls.finished || controls);
      if (done && typeof done.then === 'function') {
        armSafety();
        done.then(finish, finish);
        return;
      }
      if (controls && typeof controls.stop === 'function') safe(() => controls.stop());
      controls = null;
    } catch {
      controls = null; /* fall through to the native WAAPI reveal */
    }
  }

  try {
    animation = el.animate(
      [
        { clipPath: REVEAL_CLIP_FROM, opacity: 0, transform: REVEAL_SHIFT_FROM },
        { clipPath: REVEAL_CLIP_TO, opacity: 1, transform: REVEAL_SHIFT_TO }
      ],
      { duration: REVEAL_DURATION_MS, delay: delayMs, easing: REVEAL_EASE, fill: 'both' }
    );
    const done = () => { safe(() => animation.cancel()); finish(); };
    armSafety();
    if (animation && animation.finished && typeof animation.finished.then === 'function') {
      animation.finished.then(done, done);
    } else if (animation && typeof animation.addEventListener === 'function') {
      animation.addEventListener('finish', done, { once: true });
      animation.addEventListener('cancel', done, { once: true });
    } else {
      setTimeout(done, delayMs + REVEAL_DURATION_MS + 80);
    }
  } catch {
    finish();
  }
}

/* -------------------------------------------------------------- Lenis ----- */

async function initLenis() {
  if (state.lenis || state.lenisLoading) return;
  state.lenisLoading = true;
  let Lenis = null;
  try {
    const mod = await import('./vendor/lenis.js');
    Lenis = mod && (mod.default || mod.Lenis);
  } catch {
    Lenis = null;
  }
  state.lenisLoading = false;
  if (typeof Lenis !== 'function' || state.lenis || !state.active || state.reduced) return;
  try {
    const lenis = new Lenis(LENIS_OPTIONS);
    state.lenis = lenis;
    window.__oralLenis = lenis;
    markLenisPrevent();
    bindLenisGuards();
    syncLenisPaused();
  } catch {
    state.lenis = null;
    state.lenisPaused = false;
    safe(() => { delete window.__oralLenis; });
  }
}

function markLenisPrevent() {
  for (const el of document.querySelectorAll(LENIS_PREVENT_SELECTOR)) {
    if (typeof el.setAttribute === 'function' && !el.hasAttribute('data-lenis-prevent')) {
      el.setAttribute('data-lenis-prevent', '');
    }
  }
}

function schedulePreventScan() {
  if (state.preventQueued || !state.lenis) return;
  state.preventQueued = true;
  defer(() => {
    state.preventQueued = false;
    if (state.lenis) safe(markLenisPrevent);
  });
}

function bindLenisGuards() {
  const dialog = document.getElementById('dialog');
  if (dialog) {
    const dialogObserver = new MutationObserver(syncLenisPaused);
    dialogObserver.observe(dialog, { attributes: true, attributeFilter: ['open'] });
    state.observers.push(dialogObserver);
  }
  if (document.body) {
    const bodyObserver = new MutationObserver(() => {
      schedulePreventScan();
      syncLenisPaused();
    });
    bodyObserver.observe(document.body, { attributes: true, attributeFilter: ['class'], childList: true, subtree: true });
    state.observers.push(bodyObserver);
  }
  document.addEventListener('visibilitychange', syncLenisPaused);
}

function shouldPauseScroll() {
  if (document.hidden) return true;
  if (document.body && document.body.classList.contains('c9-lock-body')) return true;
  if (document.querySelector('#dialog[open]')) return true;
  if (document.querySelector('.c9-overlay')) return true;
  return false;
}

function syncLenisPaused() {
  const lenis = state.lenis;
  if (!lenis) return;
  const pause = shouldPauseScroll();
  if (pause === state.lenisPaused) return;
  state.lenisPaused = pause;
  safe(() => { if (pause) lenis.stop(); else lenis.start(); });
}

/* ---------------------------------------------------------------- boot ----- */

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
}
