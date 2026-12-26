import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const root = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');
const css = read('app/styles.css');
const shell = read('app/shell.css');
const appJs = read('app/app.js');
const projJs = read('app/projector.js');
const projHtml = read('projector.html');
const casino = read('app/casino-roll.js');
const roulette = read('app/roulette.js');

const compact = value => value.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, '');
const withoutComments = value => value.replace(/\/\*[\s\S]*?\*\//g, '');
const rule = (source, selector) => {
  source = withoutComments(source);
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = source.match(new RegExp('(?:^|[,}])\\s*' + escaped + '(?=\\s*[,{])'));
  if (!match) return '';
  const start = source.indexOf('{', match.index);
  return source.slice(start + 1, source.indexOf('}', start));
};
const block = (source, selector) => {
  const start = source.indexOf(selector + '{');
  assert.ok(start >= 0, 'missing CSS contract: ' + selector);
  return source.slice(start + selector.length + 1, source.indexOf('}', start));
};
const mediaBlock = (source, query) => {
  const start = source.indexOf(query + '{');
  assert.ok(start >= 0, 'missing CSS contract: ' + query);
  const open = source.indexOf('{', start);
  let depth = 1;
  for (let i = open + 1; i < source.length; i++) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}' && --depth === 0) return source.slice(open + 1, i);
  }
  assert.fail('unclosed CSS block: ' + query);
};

test('Komorebi tokens define light and dark classroom palettes', () => {
  const light = compact(block(css, ':root'));
  const dark = compact(block(css, ':root[data-theme="dark"]'));
  for (const token of ['--paper', '--ink', '--ink-soft', '--line', '--vermilion', '--focus']) {
    assert.match(light, new RegExp(token + ':#[0-9A-Fa-f]{6}'), token + ' has a light value');
    assert.match(dark, new RegExp(token + ':#[0-9A-Fa-f]{6}'), token + ' has a dark value');
  }
  assert.match(light, /color-scheme:light/);
  assert.match(dark, /color-scheme:dark/);
  assert.match(block(css, ':root'), /--font-sans:\s*"Be Vietnam Pro"/);
  assert.match(block(css, ':root'), /--font-mono:\s*"IBM Plex Mono"/);
  assert.match(block(css, 'body'), /background:var\(--paper\)/);
  assert.match(block(css, 'body'), /color:var\(--ink\)/);
  assert.doesNotMatch(css, /--m-washi|--m-ink|--m-accent|--m-shadow/);
});

test('the canonical stylesheet is loaded by all four pages and shell.css is only its alias', () => {
  for (const page of ['index.html', 'studio.html', 'roulette.html', 'projector.html']) {
    const html = read(page);
    assert.match(html, /<link rel="stylesheet" href="app\/styles\.css">/, page + ' loads canonical CSS');
    assert.doesNotMatch(html, /app\/shell\.css/, page + ' does not load a second cascade');
  }
  assert.equal(compact(withoutComments(shell)), '@importurl("./styles.css");');
});

test('Komorebi decoration stays quiet and classroom controls use tokens', () => {
  for (const selector of ['button', 'input', 'dialog', '.modalbody', '.rq-reel-strip', '.c9-reel-strip']) {
    assert.ok(css.includes(selector + '{'), selector + ' remains styled');
  }
  assert.match(block(css, ':focus-visible'), /outline:3px solid var\(--focus\)/);
  assert.match(block(css, '.skip-link:focus'), /transform:translateY\(0\)/);
  assert.match(block(css, '.sr-only'), /clip-path:inset\(50%\)/);
  assert.match(projJs, /revealStatusNode\.className='proj-verdict-status';[\s\S]*?revealStatusNode\.setAttribute\('role','status'\)/);
  assert.doesNotMatch(css, /MANGA|RUBRIC PASS|ANIME UPGRADE|data-skin="editorial"/);
  assert.match(css, /\.m-gutter[^{}]*\{display:none!important\}/);
});

test('responsive rules preserve readable controls and contain wide tables', () => {
  assert.match(css, /@media\s*\(max-width:64rem\)/);
  assert.match(css, /@media\s*\(max-width:42rem\)/);
  assert.match(block(css, '.main'), /margin-left:var\(--rail-width\)/);
  assert.match(rule(css, '.tablewrap'), /overflow:auto/);
  assert.match(rule(css, '.tablewrap'), /overscroll-behavior-inline:contain/);
  assert.match(rule(css, '.proj-tablewrap'), /overflow:auto/);
  assert.match(mediaBlock(css, '@media (max-width:64rem)'), /\.main\{margin-left:0/);
  assert.match(mediaBlock(css, '@media (max-width:42rem)'), /\.formgrid,/);
  assert.match(compact(rule(css, '.komorebi-art')), /display:grid/);
  assert.match(compact(rule(css, '.komorebi-art')), /grid-template-columns:minmax\(0,1\.6fr\)minmax\(12rem,\.7fr\)/);
  const tablet = mediaBlock(css, '@media (max-width:64rem)');
  assert.match(compact(rule(tablet, '.komorebi-art')), /grid-template-columns:minmax\(0,1fr\)/);
  assert.match(compact(rule(tablet, '.komorebi-art>figcaption')), /border-left:0/);
  assert.match(mediaBlock(css, '@media (max-width:42rem)'), /input,select,textarea\{font-size:1rem\}/);
});

test('reduced motion, forced colors and print preserve usable classroom surfaces', () => {
  const reduced = mediaBlock(css, '@media (prefers-reduced-motion:reduce)');
  assert.match(reduced, /animation-duration:\.01ms!important/);
  assert.match(reduced, /transition-duration:\.01ms!important/);
  assert.match(reduced, /\.c9-reel-strip,\.rq-reel-strip\{will-change:auto\}/);
  const forced = mediaBlock(css, '@media (forced-colors:active)');
  assert.match(forced, /background:Canvas!important;color:CanvasText!important/);
  assert.match(forced, /\.proj-fs/);
  assert.match(forced, /\.komorebi-art>img\{forced-color-adjust:none\}/);
  const print = mediaBlock(css, '@media print');
  assert.match(rule(print, ':root[data-theme="dark"]'), /color-scheme:light/);
  assert.match(rule(compact(print), '.main'), /margin:0!important/);
  assert.match(rule(compact(print), '.main'), /padding:0!important/);
  for (const selector of ['.rq-topbar', '.rq-actions', '.rq-foot', '.proj-bar']) {
    assert.match(rule(print, selector), /display:none!important/, 'print hides ' + selector);
  }
  assert.doesNotMatch(rule(print, '.rq-reel-host'), /display:none/, 'the question reel container stays on paper');
  assert.match(rule(css, '.rq-reel-strip'), /display:flex/, 'the question reels remain visible');
  assert.doesNotMatch(rule(print, '.rq-reel-strip'), /display:none/);
  assert.match(rule(print, 'thead'), /display:table-header-group/);
  assert.match(rule(print, 'details:not([open])>*:not(summary)'), /display:block!important/);
  assert.match(print, /box-shadow:none!important/);
});

test('dialogs contain scrolling and keep the selected command readable', () => {
  assert.match(block(css, 'dialog'), /max-height:calc\(100dvh - 2rem\)/);
  assert.match(block(css, 'dialog'), /overflow:hidden/);
  assert.match(block(css, '.modalbody'), /max-height:calc\(100dvh - 13rem\)/);
  assert.match(block(css, '.modalbody'), /overflow:auto/);
  assert.match(block(css, '.modalbody'), /overscroll-behavior:contain/);
  assert.match(css, /\.commandlist>button\[aria-selected="true"\]\{[^}]*background:var\(--vermilion-soft\)/);
  assert.match(css, /\.commandlist>button\[aria-selected="true"\]\{[^}]*color:var\(--vermilion-strong\)/);
});

test('reel transforms stay controllable by Web Animations and draws commit before motion', () => {
  for (const source of [projJs, casino, roulette]) {
    assert.ok(!source.includes('style="'), 'generated markup must not rely on CSP-blocked inline styles');
  }
  assert.match(block(css, '.rq-reel-strip'), /transform:translateY\(calc\(var\(--reel-h\) \* -2\)\)/);
  assert.doesNotMatch(block(css, '.rq-reel-strip'), /!important/);
  assert.match(block(css, '.proj-roll .c9-reel-strip'), /transform:translateY\(calc\(var\(--reel-h\) \* -2\)\)/);
  assert.doesNotMatch(block(css, '.proj-roll .c9-reel-strip'), /!important/);
  const lock = casino.indexOf('const assigned=await lock()');
  const tracks = casino.indexOf('function buildTracks(');
  assert.ok(lock >= 0 && tracks > lock, 'the pair is locked before the reel track is built');
  assert.match(roulette, /await transact\(s=>\{[\s\S]*?await animateReels\(/);
});

test('projector shell keeps accessible controls and a quiet answer-free stage', () => {
  assert.match(projHtml, /class="skip-link" href="#screen"/);
  assert.match(projHtml, /id="screen" class="proj-screen" tabindex="-1"/);
  assert.match(projHtml, /class="proj-understage" id="proj-understage" data-phase="waiting"/);
  assert.match(projHtml, /<button id="fullscreen" class="proj-fs"/);
  assert.match(projHtml, /id="autoread"[^>]*aria-pressed="false"/);
  assert.doesNotMatch(projHtml, /EXAM ROOM|arena-bulb|proj-understage-aurora/);
  assert.match(projJs, /revealStatusNode\.className='proj-verdict-status'/);
  assert.match(projJs, /paintUnderstage\(phase==='question'&&p\.paused\?'paused':phase\)/);
  assert.match(projJs, /async function runCasinoOnProjector\(dto\)/);
  assert.match(projJs, /strip\.animate\(/);
  assert.match(projJs, /anims\[i\]\?\.cancel\(\)/);
  for (const key of ['expected_key_points', 'common_misconceptions']) {
    assert.ok(!projJs.includes(key), 'projector source cannot read ' + key);
  }
  const sanitizer = projJs.slice(projJs.indexOf('const PROJECTOR_ALLOWED_KEYS='), projJs.indexOf('let payload='));
  const sanitize = new Function('d', withoutComments(sanitizer) + '\nreturn sanitizeProjectorDTO(d);');
  const dto = {type: 'question', question_id: 'Q1', expected_key_points: ['answer'], common_misconceptions: ['answer'], rubric: ['answer']};
  assert.deepEqual(sanitize(dto), {type: 'question', question_id: 'Q1'}, 'the DTO keeps only approved presentation fields');
});

test('projector imports neither the database nor grading core', () => {
  const imports = [...projJs.matchAll(/^import\s+.*?from\s+['"]([^'"]+)['"]/gm)].map(match => match[1]);
  assert.deepEqual(imports.sort(), ['./courses.js', './i18n.js', './projector-sync.js']);
  for (const forbidden of ['./db.js', './core.js']) {
    assert.ok(!imports.includes(forbidden), 'answer-free projector must not import ' + forbidden);
  }
  // i18n.js is a leaf module: it imports nothing and never touches question data.
  // Only import statements count; the word "import" appears inside English
  // translations, always inside a string literal, never at line start.
  const i18nJs = readFileSync(new URL('../app/i18n.js', import.meta.url), 'utf8');
  assert.ok(!/(?:^|\n)\s*import\s/.test(i18nJs), 'the language module must stay a leaf with no imports');
});

test('empty overview owns the original artwork and decorative labels are absent', () => {
  const heroStart = appJs.indexOf('class="v8-heading');
  const heroEnd = appJs.indexOf('</header>', heroStart);
  const hero = appJs.slice(heroStart, heroEnd);
  assert.match(hero, /<figure class="komorebi-art">/);
  assert.match(hero, /src="assets\/komorebi-countryside\.webp"/);
  assert.match(hero, /alt="\$\{tr\('Một ngôi lớp giữa ruộng bậc thang và một linh vật nhỏ đội lá\.'\)\}"/);
  assert.match(hero, /<figcaption>\$\{tr\('Một không gian yên tĩnh để bắt đầu buổi học\.'\)\}<\/figcaption>/);
  assert.ok(hero.indexOf('class="komorebi-art"') < hero.indexOf('class="v8-hero-copy"'));
  assert.equal((appJs.match(/class="komorebi-art"/g) || []).length, 1);
  assert.doesNotMatch(appJs, /v8-kicker|v12-eyebrow|phase-index|EXAM ROOM/);
  assert.doesNotMatch(casino, /class="m-seal"|c9-result-kicker/);
});

test('command palette exposes combobox, listbox and selected-option semantics', () => {
  assert.match(appJs, /id="cmd-search"[^>]*role="combobox"/);
  assert.match(appJs, /id="cmd-search"[^>]*aria-controls="cmd-results"/);
  assert.match(appJs, /id="cmd-results" class="commandlist" role="listbox"/);
  assert.match(appJs, /id="cmd-option-\$\{i\}" role="option" aria-selected="\$\{selected\}"/);
  assert.match(appJs, /setAttribute\('aria-activedescendant',`cmd-option-\$\{cmdActiveIdx\}`\)/);
  assert.match(appJs, /ev\.key==='ArrowDown'/);
  assert.match(appJs, /ev\.key==='ArrowUp'/);
});

test('failed approval writes keep the selection and do not report success', () => {
  const start = appJs.indexOf("if(act==='approve-selected')");
  const end = appJs.indexOf("if(act==='duplicates')", start);
  assert.ok(start >= 0 && end > start, 'approval action exists');
  const action = appJs.slice(start, end);
  const writeAt = action.indexOf('const ok=await write(');
  const guardAt = action.indexOf('if(!ok)return;');
  const clearAt = action.indexOf('selected.clear()');
  const successAt = action.indexOf('toast(`Đã đánh dấu');
  assert.ok(writeAt >= 0 && guardAt > writeAt, 'write result gates the success path');
  assert.ok(clearAt > guardAt && successAt > guardAt, 'selection and success happen only after a committed write');
});

test('projector channels and storage isolate course and demo mode', async () => {
  const sync = await import('../app/projector-sync.js');
  const real = sync.projectorChannelName('HSB3102E', sync.projectorMode(''));
  const demo = sync.projectorChannelName('HSB3102E', sync.projectorMode('?demo=1'));
  const other = sync.projectorChannelName('HSB9999E', 'real');
  assert.equal(new Set([real, demo, other]).size, 3);
  assert.equal(sync.isProjectorScope({projector_scope: 'HSB3102E::demo'}, 'HSB3102E', 'demo'), true);
  assert.equal(sync.isProjectorScope({projector_scope: 'HSB3102E::real'}, 'HSB3102E', 'demo'), false);
  assert.notEqual(sync.projectorStateKey('HSB3102E', 'real'), sync.projectorStateKey('HSB3102E', 'demo'));
});
