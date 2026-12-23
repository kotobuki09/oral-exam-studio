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

test('projector showtime stage: under-stage light deck and colorful reveal layer are wired',()=>{
 assert.match(projHtml,/class="proj-understage" id="proj-understage" data-phase="waiting"/);
 assert.match(projHtml,/proj-understage-aurora/);
 assert.match(projHtml,/proj-understage-eq/);
 assert.match(projHtml,/proj-understage-stars/);
 assert.match(projHtml,/proj-understage-scan/);
 assert.match(projJs,/function paintUnderstage\(/);
 assert.match(projJs,/paintUnderstage\(phase==='question'&&p\.paused\?'paused':phase\)/);
 assert.match(projJs,/function projConfettiBurst\(/);
 assert.match(projJs,/function projSparkBurst\(/);
 assert.match(projJs,/proj-confetti-layer/);
 assert.match(projJs,/c9-reveal-rays/);
 assert.match(projJs,/c9-pop-badge/);
 assert.match(projJs,/if\(!c9SkipFlag&&!reduced\)\{projCelebrate\.burst\('pop'\);projSparkBurst\(windows\[i\]\);\}/);
 assert.match(projJs,/projConfettiBurst\(\);/);
 assert.match(projJs,/projCanAnimate\(\)/);
 assert.match(css,/Projector Showtime: colorful anime-inspired stage layer/);
 assert.match(css,/--show-cyan:#06b6d4/);
 assert.match(css,/html\[data-theme="dark"\] body\.proj-body/);
 assert.match(css,/body\.proj-body \.proj-understage\{/);
 assert.match(css,/body\.proj-body \.proj-understage-aurora\{/);
 assert.match(css,/body\.proj-body \.c9-reveal-rays\{/);
 assert.match(css,/body\.proj-body \.proj-confetti-layer\{/);
 assert.match(css,/body\.proj-body \.c9-pop-badge\{/);
 assert.match(css,/@keyframes proj-confetti-fly/);
 assert.match(css,/@keyframes proj-anime-pop/);
 assert.match(css,/@keyframes proj-under-flow/);
 assert.match(css,/@keyframes proj-reel-digit-pop/);
 assert.match(css,/@keyframes proj-timer-alarm/);
 assert.match(shell,/body\.proj-body \.proj-understage\{/);
 assert.match(shell,/@keyframes proj-anime-pop/);
 // Reduced-motion and forced-colors must neutralize the new visual layer.
 assert.match(css,/body\.proj-body \.proj-confetti-layer,\s*\n body\.proj-body \.c9-reveal-rays,\s*\n body\.proj-body \.c9-pop-badge\{display:none!important;\}/);
 assert.match(css,/body\.proj-body \.c9-overlay\.proj-roll \*,\s*\n body\.proj-body \.c9-overlay\.proj-roll \*::before,\s*\n body\.proj-body \.c9-overlay\.proj-roll \*::after,\s*\n \.c9-confetti-particle\{animation:none!important;transition:none!important;\}/);
 assert.match(css,/@media \(forced-colors:active\)\{/);
});

test('studio draw theatre confetti has visible colorful particles and richer card reveal',()=>{
 assert.match(casino,/c9-confetti-particle/);
 assert.match(casino,/is-star/);
 assert.match(casino,/is-ribbon/);
 assert.match(css,/--c9-pop-1:#22d3ee/);
 assert.match(casino,/var\(--c9-pop-/);
 assert.match(css,/\.c9-confetti-particle\{/);
 assert.match(css,/\.c9-confetti-particle\.is-star\{/);
 assert.match(css,/\.c9-overlay:not\(\.proj-roll\)\[data-phase="revealed"\] \.c9-result::after\{/);
 // Answers still never enter the projector or question-free roulette cue.
 assert.ok(!projJs.includes('expected_key_points'));
 assert.ok(!projJs.includes('common_misconceptions'));
 assert.ok(!casino.includes('expected_key_points'));
 assert.ok(!casino.includes('common_misconceptions'));
});

test('projector question card keeps compact column headers and readable tables in showtime layer',()=>{
 assert.match(css,/body\.proj-body \.c9-overlay\.proj-roll\.is-question-screen \.draw-col-head\{/);
 assert.match(css,/body\.proj-body \.c9-overlay\.proj-roll\.is-question-screen \.draw-col-check\{/);
 assert.match(css,/body\.proj-body:has\(\.c9-overlay\) \.proj\{\s*\n height:100dvh!important/);
 assert.match(css,/body\.proj-body:has\(\.c9-overlay\) \.proj-screen\{\s*\n flex:1 1 auto!important;\s*\n min-height:0!important;\s*\n overflow-y:auto!important/);
 assert.match(css,/body\.proj-body \.c9-overlay\.proj-roll\.is-question-screen \.c9-result-question-body table th,/);
});
