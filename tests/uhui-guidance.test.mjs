import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = p => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('HTML entry points configure viewport, color-scheme, theme-color, OpenGraph, and closed dialogs', () => {
  for (const page of ['index.html', 'studio.html', 'roulette.html']) {
    const html = read(page);
    assert.match(html, /viewport-fit=cover/, page + ' includes viewport-fit=cover');
    assert.match(html, /<meta name="color-scheme" content="light dark">/, page + ' declares both color schemes');
    assert.match(html, /<link rel="stylesheet" href="app\/styles\.css">/, page + ' loads canonical CSS');
    assert.doesNotMatch(html, /app\/shell\.css/, page + ' does not load a second cascade');
    assert.match(html, /media="\(prefers-color-scheme: light\)"/, page + ' includes light theme-color');
    assert.match(html, /media="\(prefers-color-scheme: dark\)"/, page + ' includes dark theme-color');
    assert.match(html, /property="og:title"/, page + ' includes OpenGraph title');
    assert.match(html, /name="twitter:card"/, page + ' includes Twitter Card metadata');
    assert.match(html, /<dialog id="dialog"[^>]*closedby="any"/, page + ' supports declarative dialog close');
  }
  const projector = read('projector.html');
  assert.match(projector, /viewport-fit=cover/);
  assert.match(projector, /<meta name="color-scheme" content="light dark">/);
  assert.match(projector, /<link rel="stylesheet" href="app\/styles\.css">/);
  assert.match(projector, /media="\(prefers-color-scheme: light\)"/);
  assert.match(projector, /media="\(prefers-color-scheme: dark\)"/);
  assert.match(projector, /property="og:title"/);
});

test('Komorebi CSS keeps responsive inputs, typography, dark mode and contained dialogs', () => {
  const css = read('app/styles.css');
 const alias=read('app/shell.css').replace(/\/\*[\s\S]*?\*\//g,'').replace(/\s+/g,'');
 assert.equal(alias,'@importurl("./styles.css");');
  assert.match(css, /:root\{[^}]*color-scheme:light/);
  assert.match(css, /:root\[data-theme="dark"\]\{[^}]*color-scheme:dark/);
  assert.match(css, /--paper:#[0-9A-Fa-f]{6}/);
  assert.match(css, /--ink:#[0-9A-Fa-f]{6}/);
  assert.match(css, /scroll-padding-top:calc\(var\(--topbar-height\) \+ var\(--space-4\)\)/);
  assert.match(css, /@media\s*\(max-width:64rem\)/);
  assert.match(css, /@media\s*\(max-width:42rem\)/);
  assert.match(css, /input,select,textarea\{width:100%/);
  assert.match(css, /input,select,textarea\{font-size:1rem\}/);
  assert.match(css, /overflow-wrap:anywhere/);
  assert.match(css, /overscroll-behavior-inline:\s*contain/);
  assert.match(css, /dialog\{[^}]*max-height:calc\(100dvh - 2rem\)[^}]*overflow:hidden/);
  assert.match(css, /\.modalbody\{[^}]*max-height:calc\(100dvh - 13rem\)[^}]*overflow:auto[^}]*overscroll-behavior:contain/);
  assert.match(css, /scrollbar-color:/);
  assert.match(css, /text-wrap:\s*balance/);
  assert.match(css, /font-variant-numeric:\s*tabular-nums/);
  assert.match(css, /@media\s*\(prefers-reduced-motion:reduce\)/);
  assert.match(css, /@media\s*\(forced-colors:active\)/);
});

test('Application JS keeps theme, sortable tables and progressive dialog fallback', () => {
  const appJs = read('app/app.js');
  const rouletteJs = read('app/roulette.js');

  assert.match(appJs, /THEME_KEY='oral-studio-theme'/);
  assert.match(rouletteJs, /THEME_KEY='oral-studio-theme'/);
  assert.match(appJs, /data-act="theme"/);
  assert.match(rouletteJs, /data-act="theme"/);
  assert.match(appJs, /aria-sort="\$\{dir\}"/);
  assert.match(appJs, /sortTh\('sort-students'/);
  assert.match(appJs, /sortTh\('sort-grades'/);
  assert.match(appJs, /new Intl\.Collator\('vi',\s*\{numeric:true,sensitivity:'base'\}\)/);
  assert.match(appJs, /!\('closedBy' in HTMLDialogElement\.prototype\)/);
  assert.match(rouletteJs, /!\('closedBy' in HTMLDialogElement\.prototype\)/);
});
