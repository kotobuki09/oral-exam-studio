/* One-screen question roulette (v13): draw rules, import safety and entry wiring.
 * The DOM module (app/roulette.js) runs in a browser; here the pure logic is driven
 * directly and the browser module is checked at source level, like the other UI suites. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import * as R from '../app/roulette-core.js';

const root=new URL('../',import.meta.url);
const read=p=>readFileSync(new URL(p,root),'utf8');
const rouletteSource=read('app/roulette.js');
const appSource=read('app/app.js');
const indexHtml=read('index.html');
const rouletteHtml=read('roulette.html');
const studioHtml=read('studio.html');

/* ---------- pure draw rules ---------- */

const question=id=>({id,family_id:id.slice(0,-2),lecture_ids:[1],question_group:'A',
 difficulty_band:'standard',prompt_en:`Question ${id} about data quality`,version:1,
 review_status:'APPROVED',time_limit_seconds:120,integrated:false,max_score:5});

function state(questions){return {questions,settings:{},students:[],exams:[],attempts:[],audit:[]};}

test('usableQuestions keeps every loaded question except archived or lecture-less rows',()=>{
 const s=state([question('A-1'),{...question('A-2'),review_status:'ARCHIVED'},
  {...question('A-3'),lecture_ids:[]},{...question('A-4'),prompt_en:'   '},
  {...question('A-5'),conversion_required:true,prompt_en:'Convert this multiple-choice reference into an oral question.'}]);
 const ids=R.usableQuestions(s).map(q=>q.id);
 assert.deepEqual(ids,['A-1'],'archived, lecture-less, unreadable and MCQ-conversion stubs are all out of the draw');
});

test('a cycle never repeats: exhausting the bank reshuffles and covers everything again',()=>{
 const ids=Array.from({length:50},(_,i)=>`Q${String(i).padStart(3,'0')}-A`);
 // Deterministic rng: always returns the last index, a worst case for shuffling.
 const rng=n=>n-1;
 let bag=[];
 const order=[];
 for(let i=0;i<ids.length;i++){
  const r=R.pickNext(bag,ids,rng);
  assert.notEqual(r.id,null);
  order.push(r.id);
  bag=r.bag;
  assert.equal(bag.length,ids.length-i-1,'bag shrinks by exactly one per draw');
 }
 assert.equal(new Set(order).size,ids.length,'no id repeats inside one cycle');
 assert.equal(new Set(order).size,order.length);
 // New cycle starts immediately after exhaustion and still covers every id.
 const second=[];
 let b2=[];
 for(let i=0;i<ids.length;i++){const r=R.pickNext(b2,ids,rng);second.push(r.id);b2=r.bag;}
 assert.equal(new Set(second).size,ids.length,'reshuffled cycle covers the whole bank again');
});

test('ids that left the bank (archived/removed) are dropped from a persisted bag',()=>{
 const usable=['A-1','A-2','A-3'];
 const staleBag=['gone','A-2','A-3'];
 const r=R.pickNext(staleBag,usable);
 assert.equal(r.id,'A-2','the first still-usable id is drawn');
 assert.deepEqual(r.bag,['A-3']);
 const r2=R.pickNext(['obsolete'],usable);
 assert.equal(usable.includes(r2.id),true,'an empty-after-filter bag reshuffles from usable ids only');
});

test('shuffleBag is a permutation and honours the injected rng',()=>{
 const ids=['1','2','3','4','5'];
 const shuffled=R.shuffleBag(ids,()=>0); // rng(n)=0 → deterministic reversal pattern
 assert.equal(shuffled.length,ids.length);
 assert.deepEqual([...shuffled].sort(),[...ids].sort(),'same multiset, different order allowed');
 assert.deepEqual(R.shuffleBag(ids,()=>0),R.shuffleBag(ids,()=>0),'deterministic under a fixed rng');
});

test('search matches content, id and topic; empty query returns everything',()=>{
 const qs=[{...question('DB-42'),prompt_vi:'Giải thích khóa chính',topic_vi:'Khóa & ràng buộc'},
  {...question('DB-43'),prompt_en:'Explain normalization steps'}];
 assert.deepEqual(R.filterQuestions(qs,'khóa chính').map(q=>q.id),['DB-42']);
 assert.deepEqual(R.filterQuestions(qs,'db-43').map(q=>q.id),['DB-43']);
 assert.equal(R.filterQuestions(qs,'').length,2);
 assert.equal(R.filterQuestions(qs,'zzz').length,0);
});

test('search folds Vietnamese diacritics: typing without them still finds the question',()=>{
 const qs=[{...question('DB-44'),prompt_vi:'Xoá khoá chính của bảng khoá chính',topic_vi:'Khoá chính'}];
 assert.deepEqual(R.filterQuestions(qs,'khoa chinh').map(q=>q.id),['DB-44'],'khoa chinh finds Khoá chính');
 assert.deepEqual(R.filterQuestions(qs,'xoa khoa').map(q=>q.id),['DB-44'],'xoa finds Xoá');
 assert.deepEqual(R.filterQuestions(qs,'khoả chình').map(q=>q.id),['DB-44'],'wrong diacritics still match');
});

test('excerpt collapses whitespace and truncates with an ellipsis',()=>{
 const long=R.excerpt(question('X-1'),20);
 assert.ok(long.length<=20&&long.endsWith('…'),`got "${long}"`);
 assert.equal(R.excerpt({...question('X-2'),prompt_en:'  a   b  '}),'a b');
});

test('excerpt prefers the full prompt — structured prompts already contain the task',()=>{
 const q={...question('D-1'),prompt_vi:'Tình huống A.\n\nCâu hỏi B.',task_vi:'Câu hỏi B.'};
 assert.equal(R.excerpt(q),'Tình huống A. Câu hỏi B.','no duplicated tail');
});

/* ---------- entry wiring ---------- */

test('index.html is Home Studio and keeps the security pins',()=>{
 assert.ok(indexHtml.includes('app/app.js'),'index.html boots Home Studio');
 assert.ok(indexHtml.includes('app/styles.css'),'Home Studio loads app/styles.css');
 assert.match(indexHtml,/Bàn thi vấn đáp/);
 assert.match(indexHtml,/base-uri 'self'/,'CSP pins base-uri');
 assert.match(indexHtml,/default-src 'self'/);
 assert.ok(indexHtml.includes('rel="apple-touch-icon"'));
 assert.ok(!indexHtml.includes('app/roulette.js'),'the standalone roulette module must not boot on the Studio home entry');
});

test('roulette.html is the one-screen roulette entry and keeps the security pins',()=>{
 assert.ok(rouletteHtml.includes('app/roulette.js'),'roulette.html boots the roulette app');
 assert.ok(rouletteHtml.includes('app/shell.css'),'the page-scoped stylesheet is the single sheet');
 assert.match(rouletteHtml,/base-uri 'self'/,'CSP pins base-uri like the studio entry');
 assert.match(rouletteHtml,/default-src 'self'/);
 assert.ok(rouletteHtml.includes('rel="apple-touch-icon"'));
 assert.match(rouletteHtml,/Quay câu hỏi/,'the page names its one job');
 assert.ok(!rouletteHtml.includes('app/app.js'),'the studio module must not boot on the roulette entry');
});

test('studio.html preserves the compatible exam studio entry',()=>{
 assert.ok(studioHtml.includes('app/app.js'),'studio entry still boots app.js');
 assert.ok(studioHtml.includes('Bàn thi vấn đáp'));
 assert.match(studioHtml,/base-uri 'self'/,'studio keeps its CSP pins');
 assert.ok(studioHtml.includes('app/styles.css'));
});

test('offline cache and production build carry every entry and module',()=>{
 const sw=read('sw.js');
 assert.ok(sw.includes("'./index.html'"),'index.html stays available offline');
 assert.ok(sw.includes("'./roulette.html'"),'roulette.html stays available offline');
 assert.ok(sw.includes("'./studio.html'"),'studio.html stays available offline');
 assert.ok(sw.includes("'./app/roulette.js'"));
 assert.ok(sw.includes("'./app/roulette-core.js'"));
 assert.ok(sw.includes("CACHE_PREFIX = 'hsb-oral-studio-v'"),'cache-name prefix unchanged (tests pin it)');
 const build=read('tools/build.mjs');
 assert.ok(build.includes("'roulette.html'"),'build copies roulette.html to dist');
 assert.ok(build.includes("'studio.html'"),'build copies studio.html to dist');
});

test('trial mode and roulette actions are wired inside Studio and stay on the active surface',()=>{
 const coursesSource=read('app/courses.js');
 assert.match(coursesSource,/\/studio\\\.html\$/,'courseUrl preserves studio.html');
 assert.match(coursesSource,/\/roulette\\\.html\$/,'courseUrl preserves roulette.html');
 assert.match(appSource,/data-act="mode"|btn\([^\n]*'mode'/,'Studio exposes in-app Dùng thử mode switch');
 assert.match(appSource,/Quay dùng thử/,'Home Studio offers a Quay dùng thử button');
 assert.match(appSource,/goto-roulette-demo/,'Home Studio wires goto-roulette-demo action');
 assert.match(appSource,/\.\/roulette\.html/,'Studio routes roulette launch to roulette.html');
 assert.match(rouletteSource,/data-act="toggle-demo"/,'Roulette exposes a Dùng thử toggle button');
 assert.match(rouletteSource,/\.\/index\.html/,'Roulette returns to Home Studio at index.html');
});

/* ---------- roulette.js behaviour contract ---------- */

test('spin commits the draw before any animation, in place, no modal',()=>{
 const iTransact=rouletteSource.indexOf('await transact(s=>{');
 const iAnimate=rouletteSource.indexOf('await animateReels(');
 assert.ok(iTransact>=0&&iAnimate>iTransact,'the transaction precedes the reels, so animation never decides the result');
 assert.match(rouletteSource,/data-act="spin"/);
 assert.match(rouletteSource,/prefers-reduced-motion/,'reduced-motion users get an instant result');
 assert.match(rouletteSource,/Escape/,'the spin is skippable with Escape');
 assert.match(rouletteSource,/e\.code==='Space'/,'Space spins');
 assert.match(rouletteSource,/aria-live="polite"/,'the drawn question is announced');
 assert.ok(!rouletteSource.includes('c9-overlay'),'the heavyweight exam overlay is not reused here');
 assert.match(rouletteSource,/v12-source-question/,'the card reuses the shipped v12 question styles');
});

test('the no-repeat bag and last question persist in the workspace settings',()=>{
 assert.match(rouletteSource,/settings\.roulette_bag/,'the cycle bag survives reloads');
 assert.match(rouletteSource,/settings\.roulette_last/,'the last drawn question survives reloads');
 assert.match(rouletteSource,/QUESTION_DRAWN/,'draws are auditable');
});

test('import never overwrites and reports what it skipped',()=>{
 assert.match(rouletteSource,/parseBankRows|parseBank/);
 assert.match(rouletteSource,/s\.questions\.some\(q=>q\.id===raw\.id\)/,'duplicate ids are skipped, not overwritten');
 assert.match(rouletteSource,/C\.validateQuestion\(raw,false\)/,'structurally broken rows are skipped');
 assert.match(rouletteSource,/bỏ qua|không bị ghi đè/,'the preview says what was skipped');
});

test('bank download carries questions only — never students, attempts or audit',()=>{
 const i=rouletteSource.indexOf("kind:'QUESTION_BANK_EXPORT'");
 assert.ok(i>=0,'an explicit export kind exists');
 const payload=rouletteSource.slice(i,i+260);
 assert.ok(!payload.includes('attempts')&&!payload.includes('students')&&!payload.includes('audit'),'private records stay out of the bank file');
 assert.match(rouletteSource,/kind:'HSB3102E_ORAL_BACKUP'/,'full backup keeps the restore-compatible shape');
});

test('the draw keeps a capped, newest-first history for going back',()=>{
 const h1=R.pushHistory([{id:'old',at:1}], 'new', 2, 8);
 assert.deepEqual(h1.map(x=>x.id),['new','old']);
 const grown=R.pushHistory(h1,'third',3,8);
 assert.equal(grown.length,3);
 let h=[...Array(10).keys()].map(i=>({id:String(i),at:i}));
 h=R.pushHistory(h,'x',99,8);
 assert.equal(h.length,8,'history is capped');
 assert.equal(h[0].id,'x');
 const again=R.pushHistory(h,'5',100,8);
 assert.equal(again.filter(x=>x.id==='5').length,1,'a re-drawn id appears once, at the head');
 assert.equal(again[0].id,'5');
});

test('presentation, reading aloud and copy are wired to the drawn question',()=>{
 assert.match(rouletteSource,/data-act="cinema"/,'a cinema button exists');
 assert.match(rouletteSource,/requestFullscreen/,'cinema requests fullscreen, degrading gracefully');
 assert.match(rouletteSource,/fullscreenchange/,'leaving fullscreen always leaves cinema mode');
 assert.match(rouletteSource,/data-act="exit-cinema"/);
 assert.match(rouletteSource,/import \{speakQuestion,stopSpeech\} from '\.\/speech\.js';/,'the shipped speech module is reused');
 assert.match(rouletteSource,/stopSpeech\(\); \/\/ a new draw silences/,'a new draw stops the previous read');
 assert.match(rouletteSource,/navigator\.clipboard\.writeText/,'copy uses the clipboard');
 assert.match(rouletteSource,/settings\.roulette_history/,'draw history persists in the workspace');
 assert.match(rouletteSource,/rq-history-chip/,'recently drawn questions are clickable');
});

test('inline code inside a prompt is escaped exactly once',()=>{
 assert.ok(rouletteSource.includes('<code>${m}</code>'),'the backtick group reuses the already-escaped text');
 assert.ok(!rouletteSource.includes('<code>${h(m)}</code>'),'a second escape would print &lt; as literal text');
});

test('the answer timer, cycle reset and question deep-links are wired',()=>{
 assert.match(rouletteSource,/data-act="timer"/,'a pacing timer exists');
 assert.match(rouletteSource,/role="timer"/,'the countdown is announced');
 assert.match(rouletteSource,/setInterval\(tickTimer,500\)/,'it ticks without re-render churn');
 assert.match(rouletteSource,/data-act="reset-cycle"/,'the cycle can be reshuffled on demand');
 assert.match(rouletteSource,/roulette_bag=shuffleBag\(ids\)/,'reset reshuffles every usable id');
 assert.match(rouletteSource,/location\.hash\.slice\(1\)/,'#question-id deep links open the question');
 const core=read('app/roulette-core.js');
 assert.match(core,/export function fmtClock/,'clock formatting is pure and tested');
});

test('the draw is audible by default and the preference is shared with the theatre',()=>{
 assert.match(rouletteSource,/soundKey='hsb-draw-sound-optin'/,'one preference key app-wide');
 assert.match(rouletteSource,/drawSound\(i===2\?'win':'land'\)/,'each reel landing sounds');
 assert.match(rouletteSource,/drawSound\('tick'\)/,'reel ticks while cruising');
 assert.match(rouletteSource,/data-act="sound" aria-pressed/,'an accessible sound toggle exists');
});

test('the app is installable: manifest pinned to both entries and shipped offline',()=>{
 const manifest=read('manifest.webmanifest');
 const m=JSON.parse(manifest);
 assert.equal(m.display,'standalone');
 assert.equal(m.start_url,'./index.html');
 assert.ok(m.icons.some(ic=>ic.src==='icon.svg'),'the shipped SVG app icon is referenced');
 assert.ok(m.icons.some(ic=>ic.src==='assets/apple-touch-icon.png'),'the shipped touch PNG icon is referenced');
 assert.ok(Array.isArray(m.shortcuts)&&m.shortcuts.length>0,'route shortcuts are declared');
 // Every icon and shortcut target must resolve to a real shipped file, never a dead reference.
 for(const icon of m.icons) assert.ok(existsSync(new URL(icon.src,root)),`icon ${icon.src} exists in the repository`);
 for(const shortcut of m.shortcuts){
  const target=String(shortcut.url||'').replace(/^\.\//,'').split('#')[0];
  assert.ok(existsSync(new URL(target,root)),`shortcut target ${target} exists in the repository`);
 }
 for(const html of [indexHtml,rouletteHtml,studioHtml]) assert.match(html,/rel="manifest" href="manifest\.webmanifest"/);
 assert.match(read('sw.js'),/'\.\/manifest\.webmanifest'/,'offline cache ships the manifest');
 assert.match(read('tools/build.mjs'),/'manifest\.webmanifest'/,'the build ships the manifest');
});

test('no HTML entry carries a client-readable TTS token meta',()=>{
 for(const html of [indexHtml,rouletteHtml,studioHtml]) assert.ok(!/name="tts-token"/.test(html),'no tts-token meta is shipped');
});

test('no inline style attributes in generated markup — CSP style-src self drops them',()=>{
 assert.ok(!rouletteSource.includes('style="'),'the CSP blocks style="" attributes; positions belong in the stylesheet or CSSOM');
});

test('a spin cannot be disturbed: renders are deferred while the reels animate',()=>{
 assert.match(rouletteSource,/if\(busy&&\['view','clear-search'\]\.includes\(act\)\)return;/,'list actions wait for the spin to settle');
 assert.match(rouletteSource,/if\(busy\)return; \/\/ the spin's render will filter/,'typing during a spin only records the query');
});

test('the whole list row opens the question, with state for screen readers',()=>{
 assert.match(rouletteSource,/class="rq-row\$\{x\.id===currentId\?' is-current':''\}" role="listitem" data-act="view"/,'rows are clickable');
 assert.match(rouletteSource,/aria-current="true"/,'the current row is announced');
 assert.match(rouletteSource,/\$\('.v12-source-focus h2'\)\?\.focus\(\{preventScroll:true\}\);/,'viewing moves focus to the question');
});

test('print shows the question on paper without chrome',()=>{
 const css=read('app/styles.css');
 // The consolidator merges every print rule into one block and may split a grouped
 // selector into separate rules, so assert each selector independently.
 const start=css.indexOf('@media print{');
 assert.ok(start>=0,'a print stylesheet exists');
 const next=css.indexOf('\n@media',start+1);
 const print=(next<0?css.slice(start):css.slice(start,next)).replace(/\s+/g,'');
 for(const selector of ['.rq-topbar','.rq-reel-host','.rq-actions','.rq-library','.rq-foot']){
  assert.match(print,new RegExp(selector.replace('.','\\.')+'\\{[^}]*display:none'),`print hides ${selector}`);
 }
});

test('import feedback is Vietnamese, merges new ids into the running cycle, and view writes only on change',()=>{
 assert.match(rouletteSource,/IMPORT_ERROR_VI/,'common parse failures are mapped to Vietnamese guidance');
 assert.match(rouletteSource,/Không đọc được file/,'a failed file read is explained, not thrown raw');
 assert.match(rouletteSource,/roulette_bag=\[\.\.\.\(s\.settings\.roulette_bag\|\|\[\]\),\.\.\.addedIds\]/,'newly imported questions join the current no-repeat cycle');
 assert.match(rouletteSource,/if\(id!==currentId\)/,'viewing the already-shown question does not rewrite the workspace');
});
