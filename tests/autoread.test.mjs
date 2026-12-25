import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=p=>readFileSync(new URL(p,new URL('../',import.meta.url)),'utf8');
const proj=read('app/projector.js');
const html=read('projector.html');
const build=read('tools/build.mjs');

test('auto-read: the projection screen offers a toggle',()=>{
 assert.match(html,/id="autoread"/,'toggle button exists');
 assert.match(html,/aria-pressed="false"/,'starts unpressed (auto-read off by default)');
 assert.match(html,/Tự động đọc/,'label is explicit in Vietnamese');
});

test('auto-read: defaults to off and is remembered',()=>{
 assert.match(proj,/AUTO_READ_KEY/,'a storage key exists');
 assert.match(proj,/localStorage\.getItem\(AUTO_READ_KEY\)/,'reads the stored choice');
 assert.match(proj,/localStorage\.setItem\(AUTO_READ_KEY/,'persists the choice');
 assert.match(proj,/v==='yes'/,'defaults to off when unset');
});

test('auto-read: switching off stops speech already in progress',()=>{
 const fn=proj.slice(proj.indexOf('function toggleAutoRead'),proj.indexOf('/** Stop anything currently being spoken'));
 assert.match(fn,/if\(!autoRead\)stopAllSpeech\(\)/,'silences immediately when switched off');
 assert.match(proj,/function stopAllSpeech\(/,'stop helper exists');
 assert.match(proj,/speechSynthesis\?\.cancel\(\)/,'cancels the browser voice');
});

test('auto-read: off suppresses automatic speech but not the question',()=>{
 const fn=proj.slice(proj.indexOf('function speakQuestion'),proj.indexOf('/* ---------- rendering'));
 assert.match(fn,/if\(!autoRead\)return/,'returns before speaking when off');
 // The question is rendered by render(), which is not gated on autoRead.
 const render=proj.slice(proj.indexOf('function render(){'));
 assert.match(render,/renderQuestion\(p\)/,'the question view is independent of auto-read');
 assert.match(proj,/function renderQuestion\(p\)\{/,'question renderer exists');
 assert.ok(!/if\(!autoRead\)\{[\s\S]{0,80}\}else/.test(render),'the question view is not wrapped in the auto-read flag');
});

test('auto-read: the button label reflects the state',()=>{
 const fn=proj.slice(proj.indexOf('function paintAutoRead'),proj.indexOf('function toggleAutoRead'));
 assert.match(fn,/aria-pressed/,'exposes state to assistive tech');
 assert.match(fn,/BẬT/,'shows the on label');
 assert.match(fn,/TẮT/,'shows the off label');
 assert.match(fn,/is-off/,'exposes the off state for styling');
});

test('auto-read: a keyboard shortcut avoids aiming at the button',()=>{
 assert.match(proj,/addEventListener\('keydown'/,'keyboard handler present');
 assert.match(proj,/e\.key==='a'\|\|e\.key==='A'/,'A toggles auto-read');
 assert.match(proj,/!e\.metaKey&&!e\.ctrlKey&&!e\.altKey/,'ignores modified keystrokes');
});

test('auto-read: the toggle is styled and visible in forced-colors mode',()=>{
 const css=read('app/styles.css');
 assert.match(css,/\.proj-toggle(?:,|\{)[^}]*background:var\(--paper-raised\)/,'button is styled with theme tokens');
 assert.match(css,/\.proj-toggle\.is-off\{/,'off state is styled');
 const start=css.indexOf('@media (forced-colors:active)');
 assert.ok(start>=0,'forced-colors stylesheet exists');
 const end=css.indexOf('@media',start+1);
 const fc=end<0?css.slice(start):css.slice(start,end);
 assert.match(fc,/button,\s*\.btn,\s*\.rq-btn,[^{}]*\{[^}]*background:ButtonFace!important;[^}]*color:ButtonText!important\}/,'buttons use visible system colors');
});

test('build: no shared TTS token is stamped into any speaking page',()=>{
 // Speech is browser-only now: the build must never inject a client-readable secret.
 assert.ok(!build.includes('APP_TTS_TOKEN'),'the build no longer reads APP_TTS_TOKEN');
 assert.ok(!build.includes('tts-token'),'no token placeholder is required or filled');
 assert.ok(!/name="tts-token"/.test(html),'projector.html carries no token meta');
});
