import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = p => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('HTML entry points configure Modern Web Guidance viewport, color-scheme, theme-color, OpenGraph, and dialog closedby="any"', () => {
  for (const page of ['index.html', 'studio.html', 'roulette.html']) {
    const html = read(page);
    assert.match(html, /viewport-fit=cover/, `${page} must include viewport-fit=cover`);
    assert.match(html, /<meta name="color-scheme" content="light dark">/, `${page} must declare light dark color-scheme`);
    assert.match(html, /media="\(prefers-color-scheme: light\)"/, `${page} must include light theme-color`);
    assert.match(html, /media="\(prefers-color-scheme: dark\)"/, `${page} must include dark theme-color`);
    assert.match(html, /property="og:title"/, `${page} must include OpenGraph title`);
    assert.match(html, /name="twitter:card"/, `${page} must include Twitter Card metadata`);
    assert.match(html, /<dialog id="dialog"[^>]*closedby="any"/, `${page} dialog must use declarative closedby="any"`);
  }
  const projector = read('projector.html');
  assert.match(projector, /viewport-fit=cover/);
  assert.match(projector, /<meta name="color-scheme" content="light dark">/);
  assert.match(projector, /media="\(prefers-color-scheme: light\)"/);
  assert.match(projector, /media="\(prefers-color-scheme: dark\)"/);
  assert.match(projector, /property="og:title"/);
});

test('CSS implements UHUI Pillars 1-3, dark mode, dialog @starting-style, typography, and contrast adaptation', () => {
  const css = read('app/styles.css');
  const shellCss = read('app/shell.css');

  // UHUI 1: Content-First & Noise Reduction (scroll-state container query + scroll-padding)
  assert.match(css, /container-type:\s*scroll-state/);
  assert.match(css, /@container\s+scroll-state\(\(scrolled:\s*bottom\)\s+and\s+\(scrollable:\s*top\)\)/);
  assert.match(css, /scroll-padding-top:\s*4\.5rem/);
  assert.match(css, /scroll-margin-top:\s*4\.5rem/);

  // UHUI 2: Form Factor Adaptation (coarse pointer 44px targets, safe-area-inset, container queries, overscroll-behavior)
  assert.match(css, /@media\s*\(pointer:\s*coarse\)/);
  assert.match(css, /min-height:\s*44px/);
  assert.match(css, /env\(safe-area-inset-bottom/);
  assert.match(css, /container:\s*dashboard\s*\/\s*inline-size/);
  assert.match(css, /overscroll-behavior-inline:\s*contain/);

  // UHUI 3: Natural Interactions & Dialog (@starting-style, transition-behavior: allow-discrete, overscroll-behavior: contain)
  assert.match(css, /dialog:modal\s*\{\s*overscroll-behavior:\s*contain/);
  assert.match(css, /transition-behavior:\s*allow-discrete/);
  assert.match(css, /@starting-style/);
  assert.match(shellCss, /@starting-style/);

  // Dark mode & Browser UI theming
  assert.match(css, /color-scheme:\s*light dark/);
  assert.match(css, /:root\[data-theme="dark"\]/);
  assert.match(css, /@media\s*\(prefers-color-scheme:\s*dark\)/);
  assert.match(css, /scrollbar-color:/);

  // Typography & Contrast adaptation
  assert.match(css, /text-wrap:\s*balance/);
  assert.match(css, /text-wrap:\s*pretty/);
  assert.match(css, /font-variant-numeric:\s*tabular-nums/);
  assert.match(css, /@media\s*\(prefers-contrast:\s*more\)/);
});

test('Application JS wires dark-mode toggle, sortable tables with aria-sort, and progressive enhancement fallbacks', () => {
  const appJs = read('app/app.js');
  const rouletteJs = read('app/roulette.js');

  assert.match(appJs, /THEME_KEY='oral-studio-theme'/);
  assert.match(rouletteJs, /THEME_KEY='oral-studio-theme'/);
  assert.match(appJs, /data-act="theme"/);
  assert.match(rouletteJs, /data-act="theme"/);

  // Sortable tables with aria-sort and button headers
  assert.match(appJs, /aria-sort="\$\{dir\}"/);
  assert.match(appJs, /sortTh\('sort-students'/);
  assert.match(appJs, /sortTh\('sort-grades'/);
  assert.match(appJs, /new Intl\.Collator\('vi',\s*\{numeric:true,sensitivity:'base'\}\)/);

  // Progressive fallbacks for dialog closedBy and CSS scroll-state
  assert.match(appJs, /!\('closedBy' in HTMLDialogElement\.prototype\)/);
  assert.match(rouletteJs, /!\('closedBy' in HTMLDialogElement\.prototype\)/);
  assert.match(appJs, /container-type:\s*scroll-state/);
  assert.match(rouletteJs, /container-type:\s*scroll-state/);
});
