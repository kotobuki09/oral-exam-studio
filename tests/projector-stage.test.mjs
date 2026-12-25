import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const root=new URL('../',import.meta.url);
const read=p=>readFileSync(new URL(p,root),'utf8');
const css=read('app/styles.css');
const shell=read('app/shell.css');
const projJs=read('app/projector.js');
const projHtml=read('projector.html');
const casino=read('app/casino-roll.js');
const roulette=read('app/roulette.js');

test('projector stage keeps the bold manga shell: skip link, quiet understage, hidden status region',()=>{
 assert.match(projHtml,/class="skip-link" href="#screen"/);
 assert.match(projHtml,/id="screen" class="proj-screen" tabindex="-1"/);
 assert.match(projHtml,/class="proj-understage" id="proj-understage" data-phase="waiting"/);
 assert.doesNotMatch(projHtml,/proj-understage-aurora|proj-understage-eq|proj-understage-stars|proj-understage-scan/);
 assert.doesNotMatch(projHtml,/arena-bulb/);
 assert.match(projHtml,/<button id="fullscreen" class="proj-fs"/);
 assert.match(projJs,/function paintUnderstage\(/);
 assert.match(projJs,/paintUnderstage\(phase==='question'&&p\.paused\?'paused':phase\)/);
 // Manga × Anime layer present with heavy ink frames and hard print shadows.
 assert.match(css,/MANGA × ANIME UPGRADE LAYER/);
 assert.match(css,/--m-shadow:5px 5px 0 var\(--m-hard\)/);
 assert.match(css,/html\[data-skin="editorial"\] body\.proj-body \.proj-bar\{/);
 assert.match(css,/html\[data-skin="editorial"\] body\.proj-body \.proj-sheet-top\{/);
 assert.match(css,/html\[data-skin="editorial"\] body\.proj-body \.proj-understage\{/);
 // Screen-reader-only status live region is styled in CSS rather than inline styles (CSP-safe).
 assert.match(projJs,/revealStatusNode\.className='proj-verdict-status'/);
 assert.match(css,/\.proj-verdict-status\{[^}]*clip-path:inset\(50%\)!important/);
 assert.match(shell,/\.proj-verdict-status\{/);
 assert.match(shell,/\.proj-sheet-top\{/);
 assert.match(shell,/\.proj-understage\{/);
});

test('projector screens render a bold ribbon + paper examination slip and omikuji draw deck',()=>{
 const qStart=projJs.indexOf('function c9BuildScreen(');
 assert.ok(qStart>0);
 const qBlock=projJs.slice(qStart,projJs.indexOf('async function runCasinoOnProjector',qStart));
 const qBranch=qBlock.slice(qBlock.indexOf('if(isQuestion){'),qBlock.indexOf('const checkSvg='));
 assert.match(qBranch,/proj-sheet-top/);
 assert.match(qBranch,/c9-qid-chip/);
 assert.match(qBranch,/id="proj-card-timer"/);
 assert.ok(!qBranch.includes('c9-ticket-stub'),'question slip must not render a ribbon stub');
 assert.ok(!qBranch.includes('class="m-seal"'),'question slip must not render a stamp overlay');
 assert.ok(!qBranch.includes('c9-pop-badge'),'question slip must not render pop badges');
 assert.ok(!qBranch.includes('c9-slot'),'question slip must not render the slot deck');
 // Draw branch keeps the locked values contract and exposes safe hooks.
 assert.match(qBlock,/class="c9-slot draw-deck"/);
 assert.match(qBlock,/data-draw-skip/);
 assert.match(qBlock,/data-c9-status data-roll-status/);
 assert.match(projJs,/async function runCasinoOnProjector\(dto\)/);
 assert.match(projJs,/strip\.animate\(/);
 assert.match(projJs,/anims\[i\]\?\.cancel\(\)/);
 // Question slip uses the cream paper ticket with hard print shadow and hidden icon badge.
 assert.match(css,/c9-overlay\.proj-roll\.is-question-screen \.c9-result\{[\s\S]*?box-shadow:6px 6px 0 var\(--m-hard\)!important/);
 assert.match(css,/body\.proj-body \.c9-overlay\.proj-roll\.is-question-screen \.c9-ticket-topic-badge/);
 assert.match(css,/html\[data-skin="editorial"\] body\.proj-body \.is-draw-screen \.c9-reel-window\.has-landed/);
});

test('reel geometry contract: resting offsets come from CSS custom properties, never inline style attributes',()=>{
 for(const src of [projJs,casino,roulette]){
  assert.ok(!src.includes('style="'),'markup must not contain inline style="" attributes blocked by CSP');
 }
 // Resting transform must NOT be !important so WAAPI and inline style.transform can drive strips.
 assert.match(css,/html\[data-skin="editorial"\] \.rq-reel-strip\{transform:translateY\(calc\(var\(--reel-h,68px\) \* -2\)\)\}/);
 assert.match(css,/html\[data-skin="editorial"\] body\.proj-body \.is-draw-screen \.c9-reel-strip\{transform:translateY\(calc\(var\(--reel-cell-h,92px\) \* -2\)\)\}/);
 assert.match(css,/html\[data-skin="editorial"\] \.rq-reel-window::before,\s*\nhtml\[data-skin="editorial"\] \.rq-reel-window::after\{display:none!important;content:none!important\}/);
 // The rolling host lays direct .rq-reel children out in one centered row.
 assert.match(css,/html\[data-skin="editorial"\] \.rq-reel-host\{[\s\S]*?display:flex!important;[\s\S]*?flex-direction:row!important/);
 // Pair is locked in DB before reel motion (casinoDraw awaits lock before buildTracks).
 assert.match(casino,/const assigned=await lock\(\)/);
 assert.ok(casino.indexOf('const assigned=await lock()')<casino.indexOf('function buildTracks('));
 assert.match(casino,/anims\.forEach\(a=>a\?\.cancel\(\)\)/);
 // Vietnamese-safe typefaces replace latin-only poster/space fonts.
 assert.ok(!css.includes('Space Grotesk'),'Space Grotesk fully removed from CSS tokens and faces');
 assert.ok(!css.includes('Dela Gothic One'),'Dela Gothic One fully removed from CSS tokens and faces');
 assert.ok(!css.includes('Noto Serif'),'unused Noto Serif removed');
 assert.match(css,/font-family:"IBM Plex Mono"/);
 assert.ok(css.includes('--m-num:"IBM Plex Mono"'));
 assert.ok(css.includes('--m-mono:"IBM Plex Mono"'));
});

test('answer-key security boundary and manga palette tokens stay intact',()=>{
 for(const src of [projJs,casino]){
  assert.ok(!src.includes('expected_key_points'));
  assert.ok(!src.includes('common_misconceptions'));
  assert.ok(!src.includes('#f43f5e')&&!src.includes('#8b5cf6'),'no legacy neon magenta/violet palette');
 }
 assert.match(roulette,/function instructorAnswerHTML\(q\)/);
 assert.ok(!/instructorAnswerHTML\(q\)[\s\S]{0,400}open>/.test(roulette.slice(roulette.indexOf('function instructorAnswerHTML(q)'))));
 assert.ok(css.includes('body.rq-cinema .rq-answer-panel{display:none!important}'));
 // Bold manga palette: washi paper, sumi ink, vermilion, gold, hard print shadow.
 assert.ok(css.includes('--m-washi:#F7F3E8'));
 assert.ok(css.includes('--m-ink:#111114'));
 assert.ok(css.includes('--m-accent:#E63946'));
 assert.ok(css.includes('--m-accent:#FF453A'));
 assert.ok(css.includes('--m-gold:#D98A1C'));
 assert.match(css,/@media \(prefers-reduced-motion:reduce\)\{[\s\S]*?\.rq-seal/);
 assert.match(css,/@media \(forced-colors:active\)\{/);
});

test('roulette draw ceremony: live drawing panel, landed echo strip and vermilion seal choreography',()=>{
 assert.match(roulette,/function drawingHTML\(/);
 assert.match(roulette,/function drawnStripHTML\(/);
 assert.match(roulette,/function prefersReducedMotion\(/);
 assert.match(roulette,/data-draw-step="\$\{i\}"/);
 assert.match(roulette,/data-draw-live/);
 assert.match(roulette,/cardHost\.classList\.add\('is-drawing'\)/);
 assert.match(roulette,/class="rq-drawn-strip/);
 assert.match(roulette,/class="rq-seal"/);
 assert.ok(roulette.indexOf('await animateReels(reelsHost,drawValues)')<roulette.indexOf('setTimeout(resolve,240)'));
 assert.match(css,/html\[data-skin="editorial"\] \.rq-hero\.is-rolling \.rq-card\.is-drawing\{[\s\S]*?opacity:1!important;[\s\S]*?filter:none!important/);
 assert.match(css,/@keyframes rq-ink-sweep\{/);
 assert.match(css,/@keyframes rq-seal-stamp\{/);
 assert.match(css,/@keyframes rq-slip-in\{/);
 assert.match(css,/\.rq-card\.is-just-drawn \.v12-source-question\{animation:rq-slip-in/);
 assert.match(css,/html\[data-skin="editorial"\] \.rq-seal\{/);
 assert.match(css,/html\[data-skin="editorial"\] \.rq-drawn-strip\{/);
 assert.match(css,/@media \(prefers-reduced-motion:reduce\)\{[\s\S]*?\.rq-seal,[\s\S]*?animation:none!important\}/);
 assert.match(shell,/\.rq-drawing\{/);
 assert.match(shell,/\.rq-seal\{/);
});

test('rubric precision-craft invariants: sidebar fit, ink headers, single seal, AA badges and clean bars',()=>{
 assert.ok(css.includes('RUBRIC PASS 7'),'precision pass 7 layer present');
 assert.match(css,/html\[data-skin="editorial"\] \.sidebar\{[\s\S]*?overflow-y:auto!important/);
 assert.match(css,/html\[data-skin="editorial"\] main th\{[\s\S]*?background:#111114!important;color:#F7F4EC!important/);
 assert.match(css,/\.tablewrap tbody tr:nth-child\(even\) td\{background:rgba\(247,244,236,\.05\)!important\}/);
 assert.ok(css.includes('html[data-skin="editorial"] .rq-card.is-just-drawn::after{content:none!important;display:none!important}'),'legacy OK stamp cannot collide with ĐÃ RÚT seal');
 assert.ok(css.includes('content:"VẤN ĐÁP / ĐỀ THI"!important'),'vertical tag has proper space before THI');
 assert.match(css,/\.v12-state-pill span\{[\s\S]*?background:#111114!important;color:#FFFDF8!important/);
 assert.match(css,/\.exam-phase\.is-current \.phase-index\{background:var\(--m-accent\)!important;color:#FFFDF8!important/);
 assert.match(css,/\.v12-grade-pill small\{color:#FFFDF8!important/);
 assert.ok(css.includes('.v12-hist-col:has(i.htr-0) b'),'zero-count chart badges quieted');
 assert.ok(css.includes('.v12-qgroup[open] > .v12-qgroup-head::before'),'bank group accordion toggle styled');
 assert.ok(shell.includes('VẤN ĐÁP / ĐỀ THI')&&shell.includes('.rq-btn-ghost'),'generated shell.css includes pass 7 roulette rules');
});

test('rubric pass 8 invariants: projector standby DTO pipeline, modal containment and print craft',()=>{
 const appJs=read('app/app.js');
 assert.ok(css.includes('RUBRIC PASS 8'),'pass 8 layer present');
 // Standby DTOs flow from Studio publish() to both channels, and stale localStorage questions are cleared.
 assert.match(appJs,/dto\.type==='question'\|\|dto\.type==='rolling'\|\|dto\.type==='waiting'/);
 assert.match(appJs,/else if\(dto\.type==='waiting'\)localStorage\.removeItem\(SHARED_PROJECTOR_STATE_KEY\);/);
 assert.match(projJs,/if\(token\)return \{type:'waiting'\};/);
 assert.match(projJs,/function handleIncomingDTO\(d\)\{\s*if\(d\?\.type==='skip'\)\{c9Skip\(\);return;\}\s*if\(!d\|\|!\['question','rolling','waiting'\]\.includes\(d\.type\)\)return;/);
 // Modal containment and AA surfaces.
 assert.match(css,/html\[data-skin="editorial"\] dialog\[open\]\{\s*display:flex!important;flex-direction:column!important;/);
 assert.match(css,/html\[data-skin="editorial"\] dialog \.modalbody\{\s*flex:1 1 auto!important;min-height:0!important;overflow-y:auto!important/);
 assert.match(css,/html\[data-skin="editorial"\] dialog \.modalhead\{[\s\S]*?background:#111114!important;color:#F7F4EC!important;/);
 assert.ok(appJs.includes('firstField.focus({preventScroll:true})'),'modal initial focus uses preventScroll');
 assert.ok(appJs.includes('class="import-preview-table"'),'import preview table tagged for non-wrapping IDs');
 // Final print rules beat later layout !important rules.
 assert.ok(css.includes('@page{size:A4 landscape;margin:11mm}'));
 assert.match(css,/@media print\{[\s\S]*?html\[data-skin="editorial"\] body:not\(\[data-page="home"\]\) \.main\{[\s\S]*?margin:0!important/);

 assert.match(css,/html\[data-skin="editorial"\] #cmd-results button\.is-selected\{[\s\S]*?background:var\(--m-accent-soft\)!important;color:var\(--m-accent-ink\)!important;/,'pass 9 palette selection overrides ID-based muted rule');

 assert.match(css,/html\[data-skin="editorial"\] #cmd-results button\.is-selected\{[\s\S]*?background:var\(--m-accent-soft\)!important;color:var\(--m-accent-ink\)!important;/,'pass 9 palette selection overrides ID-based muted rule');
});

test('rubric pass 10 invariants: ruled ledger strips, TOC folio nav, calm status bar, honest zero histogram',()=>{
 assert.ok(css.includes('RUBRIC PASS 10'),'pass 10 layer present');
 assert.ok(css.includes('Rubric PASS 10'.replace('Rubric','RUBRIC'))||css.includes('RUBRIC PASS 10b'));
 // Equal-column ledger grid overrides legacy 5/3/2/2 bento spans so no cards wrap & get clipped.
 assert.match(css,/@media \(min-width:981px\)\{[\s\S]*?html\[data-skin="editorial"\] \.v8-facts\{[\s\S]*?grid-template-columns:repeat\(4,minmax\(0,1fr\)\)!important/);
 assert.match(css,/html\[data-skin="editorial"\] \.v8-facts>\.v8-fact,[\s\S]*?border:0!important;border-radius:0!important;box-shadow:none!important;/);
 // Palette discipline: pastel mint readiness dot replaced by sumi black, KPI icon unboxed.
 assert.match(css,/html\[data-skin="editorial"\] \.v12-ready-dot\{[\s\S]*?background:#111114!important;color:#FFFDF8!important;/);
 assert.match(css,/html\[data-skin="editorial"\] \.sa-kpi-icon\{[\s\S]*?background:transparent!important;border:0!important;box-shadow:none!important;/);
 // Magazine TOC numbering and flat ink active nav.
 assert.ok(css.includes('content:counter(oes-nav-toc,decimal-leading-zero);'));
 assert.match(css,/html\[data-skin="editorial"\] \.sidebar \.navbtn\.active,[\s\S]*?background:#26262E!important;color:#FFFDF8!important;/);
 // Calm status bar & honest zero-data histogram with Vietnamese note.
 assert.match(css,/html\[data-skin="editorial"\] \.v12-state-pill span,[\s\S]*?background:#111114!important;color:#FFFDF8!important;/);
 assert.ok(css.includes('Chưa có lượt điểm đã chốt trong phạm vi này'));
});

test('rubric pass 10 invariants: ruled ledger strips, TOC folio nav, calm status bar, honest zero histogram',()=>{
 assert.ok(css.includes('RUBRIC PASS 10'),'pass 10 layer present');
 assert.ok(css.includes('Rubric PASS 10'.replace('Rubric','RUBRIC'))||css.includes('RUBRIC PASS 10b'));
 // Equal-column ledger grid overrides legacy 5/3/2/2 bento spans so no cards wrap & get clipped.
 assert.match(css,/@media \(min-width:981px\)\{[\s\S]*?html\[data-skin="editorial"\] \.v8-facts\{[\s\S]*?grid-template-columns:repeat\(4,minmax\(0,1fr\)\)!important/);
 assert.match(css,/html\[data-skin="editorial"\] \.v8-facts>\.v8-fact,[\s\S]*?border:0!important;border-radius:0!important;box-shadow:none!important;/);
 // Palette discipline: pastel mint readiness dot replaced by sumi black, KPI icon unboxed.
 assert.match(css,/html\[data-skin="editorial"\] \.v12-ready-dot\{[\s\S]*?background:#111114!important;color:#FFFDF8!important;/);
 assert.match(css,/html\[data-skin="editorial"\] \.sa-kpi-icon\{[\s\S]*?background:transparent!important;border:0!important;box-shadow:none!important;/);
 // Magazine TOC numbering and flat ink active nav.
 assert.ok(css.includes('content:counter(oes-nav-toc,decimal-leading-zero);'));
 assert.match(css,/html\[data-skin="editorial"\] \.sidebar \.navbtn\.active,[\s\S]*?background:#26262E!important;color:#FFFDF8!important;/);
 // Calm status bar & honest zero-data histogram with Vietnamese note.
 assert.match(css,/html\[data-skin="editorial"\] \.v12-state-pill span,[\s\S]*?background:#111114!important;color:#FFFDF8!important;/);
 assert.ok(css.includes('Chưa có lượt điểm đã chốt trong phạm vi này'));
});

test('rubric pass 11 invariants: Japanese institutional system, hairline surfaces and paint-color correctness',()=>{
 assert.ok(css.includes('RUBRIC PASS 11 — Japanese institutional & editorial web system'));
 assert.ok(css.includes('RUBRIC PASS 11b')&&css.includes('RUBRIC PASS 11c'));
 // Refined shu-iro vermilion + washi + sumi palette in both themes.
 assert.ok(css.includes('--m-accent:#BC2F29'));
 assert.ok(css.includes('--m-washi:#F5F3EE'));
 assert.ok(css.includes('--m-ink:#1E1E1C'));
 assert.ok(css.includes('--m-washi:#161615'));
 // Flat paper, hairline borders, no hard print shadows on resting components.
 assert.match(css,/html\[data-skin="editorial"\]:not\(#q\) :is\(\s*\.panel,\.m-panel,\.questionhero/);
 // Paint correctness: bind -webkit-text-fill-color to computed color so legacy ivory fills cannot hide labels.
 assert.match(css,/-webkit-text-fill-color:currentColor!important/);
 assert.match(css,/main th \.th-sort-btn/);
 // Consistent projector & roulette typographic metadata and clean reel windows.
 assert.match(css,/body\.proj-body \.proj-vn-meta span/);
 assert.match(css,/html\[data-skin="editorial"\]:not\(#q\) \.rq-reel-window/);
 // Generated page-scoped stylesheet carries the shared system.
 assert.ok(shell.includes('--m-accent:#BC2F29'),'shell.css carries the Pass 11 token system');
 assert.ok(shell.includes('-webkit-text-fill-color:currentColor!important'),'shell.css carries paint-color correctness');
});

test('rubric pass 12 invariants: horizontal Japanese masthead without a permanent left rail',()=>{
 const appJs=read('app/app.js');
 assert.ok(css.includes('RUBRIC PASS 12'),'pass 12 layer present');
 assert.ok(appJs.includes('<header class="masthead">')&&appJs.includes('<aside class="sidebar" id="navigation"'),'navigation is nested inside the masthead');
 assert.ok(appJs.includes('$(\'.sidebar .v12-nav-close\')?.focus()'),'mobile drop-down focuses its close control');
 assert.match(css,/html\[data-skin="editorial"\]:not\(#q\) \.masthead\{[\s\S]*?position:sticky!important;top:0!important/);
 assert.match(css,/html\[data-skin="editorial"\]:not\(#q\) \.main\{[\s\S]*?margin-left:0!important/);
 assert.match(css,/html\[data-skin="editorial"\]:not\(#q\) \.sidebar nav\{[\s\S]*?flex-direction:row!important/);
 assert.match(css,/html\[data-skin="editorial"\]:not\(#q\) \.sidebar \.navbtn\.active,[\s\S]*?border-bottom:2px solid var\(--m-accent\)!important/);
 assert.match(css,/html\[data-skin="editorial"\]:not\(#q\) \.sidebar > :is\(\.sa-quick-row,\.v6-nav-caption,\.v6-rail-separator,\.side-bottom,\.v12-nav-close\)/);
 assert.match(css,/html\[data-skin="editorial"\]:not\(#q\) body\.menu-open \.sidebar\{[\s\S]*?visibility:visible!important/);
});

test('rubric pass 12b invariants: sumi CTAs and locked-pair preview replace slot-machine ready panel',()=>{
 assert.ok(css.includes('RUBRIC PASS 12b'),'pass 12b layer present');
 // Primary actions are ink-black with a vermilion left bar (dark mode inverts to paper black on ink).
 assert.match(css,/html\[data-skin="editorial"\]:not\(#q\) :is\(button\.primary,button\.v8-button-dark,\.sa-quick-create,\.main button\.c9-spin-cta\)\{[\s\S]*?background:#111114!important;[\s\S]*?border-left:3px solid var\(--m-accent\)!important;[\s\S]*?border-radius:0!important/);
 assert.match(css,/html\[data-skin="editorial"\]\[data-theme="dark"\]:not\(#q\) :is\(button\.primary,button\.v8-button-dark,\.sa-quick-create,\.main button\.c9-spin-cta\)\{[\s\S]*?background:#FFFDF8!important;[\s\S]*?color:#111114!important/);
 // Locked-pair preview card is rendered; the old "?" slot machine columns are hidden.
 assert.ok(casino.includes('class="c9-pair-card"'),'ready panel renders the locked-pair card');
 assert.ok(casino.includes('class="c9-pair-slot"'),'pair card contains two slots');
 const readyPanel=casino.slice(casino.indexOf('function casinoReadyPanel('),casino.indexOf('export async function casinoDraw('));
 assert.doesNotMatch(readyPanel,/class="c9-machine[^"]*"/,'ready panel must not use the c9-machine block');
 assert.doesNotMatch(readyPanel,/<span class="c9-reel-symbol">\?<\/span>/,'ready panel must not show literal "?" slot symbols');
 assert.match(css,/html\[data-skin="editorial"\]:not\(#q\) \.c9-pair-card\{[\s\S]*?border-top:2px solid var\(--m-accent\)!important;[\s\S]*?border-radius:0!important/);
 assert.match(css,/html\[data-skin="editorial"\]:not\(#q\) \.c9-machine\{display:none!important\}/);
});
