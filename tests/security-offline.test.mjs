/**
 * Phase 0 security & offline-update slice.
 *
 * 1. No projector relay: server.mjs has no /api/projector-sync route, binds loopback by
 *    default and app JS never calls a network relay (same-browser sync stays local).
 * 2. No client-readable paid TTS secret: build.mjs/server.mjs never inject a token into
 *    HTML and speech.js uses the browser voice only.
 * 3. Service worker updates are explicit: install never calls skipWaiting(), the app only
 *    sends SKIP_WAITING on operator confirmation and refuses to swap versions while an
 *    attempt is live.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';
import path from 'node:path';
import {tr} from '../app/i18n.js';

const rootPath=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const read=p=>readFileSync(path.join(rootPath,p),'utf8');

const serverSource=read('server.mjs');
const buildSource=read('tools/build.mjs');
const swSource=read('sw.js');
const appSource=read('app/app.js');
const projectorSource=read('app/projector.js');
const rouletteSource=read('app/roulette.js');
const speechSource=read('app/speech.js');
const htmlPages=['index.html','studio.html','projector.html','roulette.html'].map(page=>[page,read(page)]);

// ---------------------------------------------------------------- 1. projector relay removed

test('server: the projector relay route and its state are gone',()=>{
 assert.ok(!serverSource.includes('/api/projector-sync'),'no /api/projector-sync route');
 assert.ok(!serverSource.includes('projector-sync'),'no relay naming left behind');
 assert.ok(!serverSource.includes('projectorRelay'),'no relay state');
 assert.ok(!serverSource.includes('questionToProjectorDTO'),'no relay-only DTO builder');
 assert.ok(!serverSource.includes('starterQuestions'),'no demo bank loaded for the relay');
 assert.ok(!serverSource.includes('demo-bank'),'no demo bank read for the relay');
});

test('server: binds loopback by default, HOST is an explicit override',()=>{
 assert.match(serverSource,/const HOST=\(process\.env\.HOST\|\|'127\.0\.0\.1'\)\.trim\(\)\|\|'127\.0\.0\.1';/,'default host is 127.0.0.1');
 assert.match(serverSource,/server\.listen\(PORT,HOST,/,'listen uses HOST, never a hardcoded wildcard');
 assert.ok(!/server\.listen\(PORT,\s*['"]0\.0\.0\.0['"]/.test(serverSource),'never defaults to every interface');
 assert.ok(!serverSource.includes("'0.0.0.0'")||/HOST=?['"]?.*0\.0\.0\.0|HOST=0\.0\.0\.0|for example HOST=0\.0\.0\.0/.test(serverSource),'only an explicit documented override may mention 0.0.0.0');
});

test('server: static path traversal protection and headers are preserved',()=>{
 assert.match(serverSource,/if\(!file\.startsWith\(root\+path\.sep\)\)\{res\.writeHead\(403\)/,'traversal outside the root is refused');
 assert.match(serverSource,/'X-Content-Type-Options':'nosniff'/);
 assert.match(serverSource,/'Referrer-Policy':'no-referrer'/);
 assert.match(serverSource,/'Cache-Control':'no-cache'/);
 assert.match(serverSource,/if\(req\.method!=='GET'&&req\.method!=='HEAD'\)/,'static server only serves GET/HEAD');
});

test('app JS: no network relay call anywhere, local projector sync intact',()=>{
 for(const [name,source] of [['app/app.js',appSource],['app/projector.js',projectorSource],['app/roulette.js',rouletteSource],['app/speech.js',speechSource]]){
  assert.ok(!source.includes('/api/projector-sync'),`${name} must not call the removed relay`);
  assert.ok(!source.includes('syncFromServer'),`${name} must not poll the server`);
  assert.ok(!source.includes('/.netlify/functions/tts'),`${name} must not call the paid TTS proxy from the browser`);
 }
 // Instructor console delivers over BroadcastChannel + the shared localStorage key.
 assert.match(appSource,/projectorChannelName\(COURSE_ID,mode\)/);
 assert.match(appSource,/if\(sharedProjectorChannel\)sharedProjectorChannel\.postMessage\(dto\);/);
 assert.match(appSource,/localStorage\.setItem\(SHARED_PROJECTOR_STATE_KEY,JSON\.stringify\(dto\)\)/);
 assert.match(appSource,/if\(projectorChannel\)projectorChannel\.postMessage\(dto\);/);
 // Roulette keeps its channel and localStorage delivery for both question and rolling cues.
 assert.match(rouletteSource,/projectorChannelName\(COURSE_ID,mode\)/);
 assert.match(rouletteSource,/projSync\?\.postMessage\(dto\);/);
 assert.match(rouletteSource,/projSync\?\.postMessage\(rollCue\);/);
 assert.match(rouletteSource,/localStorage\.setItem\(PROJ_STATE_KEY,JSON\.stringify\(rollCue\)\)/,'rolling cue also reaches the projector through localStorage');
 // Projector listens on both channels and the storage event for question, rolling and standby DTOs.
 assert.match(projectorSource,/channel\.onmessage=e=>handleIncomingDTO\(e\.data\);/);
 assert.match(projectorSource,/sharedChannel\.onmessage=e=>handleIncomingDTO\(e\.data\);/);
 assert.match(projectorSource,/if\(d&&\['question','rolling','waiting'\]\.includes\(d\.type\)\)handleIncomingDTO\(d\);/);
 // The projector's own draw-new control is a local preview, never a server draw.
 assert.match(projectorSource,/function drawDirectOnProjector\(\)\{/);
 assert.ok(projectorSource.includes('startProjectorPreview(data.dto)'),'local draw still routes through the preview');
 assert.ok(!projectorSource.includes("action:'draw'"),'no server draw request');
 assert.ok(!projectorSource.includes('syncInFlight'),'no server poll state');
});

// ---------------------------------------------------------------- 2. no client-readable TTS secret

test('build and server never inject APP_TTS_TOKEN into HTML',()=>{
 assert.ok(!buildSource.includes('APP_TTS_TOKEN'),'build no longer reads APP_TTS_TOKEN');
 assert.ok(!buildSource.includes('tts-token'),'build has no token placeholder step');
 assert.match(buildSource,/stampServiceWorker\(await readFile\(swPath,'utf-8'\),pkg\.version\)/,'version stamping stays');
 assert.ok(!serverSource.includes('APP_TTS_TOKEN'),'server no longer reads APP_TTS_TOKEN');
 assert.ok(!serverSource.includes('<meta name="tts-token"'),'server no longer substitutes a token meta');
});

test('no HTML page carries a token meta or window token',()=>{
 for(const [page,html] of htmlPages){
  assert.ok(!/name="tts-token"/.test(html),`${page} carries no tts-token meta`);
  assert.ok(!html.includes('__TTS_TOKEN__'),`${page} carries no token literal`);
  assert.match(html,/http-equiv="Content-Security-Policy"/,`${page} keeps its CSP`);
 }
});

test('speech.js never reads a token or calls the proxy; ttsToken stays empty',()=>{
 assert.ok(!speechSource.includes('tts-token'));
 assert.ok(!speechSource.includes('__TTS_TOKEN__'));
 assert.ok(!speechSource.includes('x-app-token'));
 assert.ok(!speechSource.includes('netlify'));
 assert.ok(!/\bfetch\s*\(/.test(speechSource),'no network call from speech');
 assert.match(speechSource,/export function ttsToken\(\)\{return '';\}/);
 assert.match(speechSource,/return browserVoice\(input,lang\);/);
 assert.ok(!projectorSource.includes('ttsToken'),'projector has no token helper');
 assert.ok(!projectorSource.includes('tts-token'),'projector reads no token meta');
});

test('speech.js speaks through window.speechSynthesis and makes no fetch',async()=>{
 const speech=await import('../app/speech.js');
 const previous={window:globalThis.window,Utterance:globalThis.SpeechSynthesisUtterance,fetch:globalThis.fetch};
 const spoken=[];
 let fetchCalls=0;
 class FakeUtterance{constructor(text){this.text=text;}}
 globalThis.SpeechSynthesisUtterance=FakeUtterance;
 globalThis.window={speechSynthesis:{getVoices:()=>[],cancel(){},resume(){},speak(u){spoken.push(u);}},SpeechSynthesisUtterance:FakeUtterance};
 globalThis.fetch=async()=>{fetchCalls++;throw Error('network must not be used');};
 try{
  assert.equal(speech.ttsToken(),'','no token is ever exposed to the page');
  const engine=await speech.speakQuestion('Xin chào','vi');
  assert.equal(engine,'browser');
  assert.equal(fetchCalls,0,'the paid TTS proxy is never called');
  assert.equal(spoken.length,1);
  assert.equal(spoken[0].text,'Xin chào');
  assert.equal(spoken[0].lang,'vi-VN');
  speech.stopSpeech();
 }finally{
  if(previous.window===undefined)delete globalThis.window;else globalThis.window=previous.window;
  if(previous.Utterance===undefined)delete globalThis.SpeechSynthesisUtterance;else globalThis.SpeechSynthesisUtterance=previous.Utterance;
  if(previous.fetch===undefined)delete globalThis.fetch;else globalThis.fetch=previous.fetch;
 }
});

// ---------------------------------------------------------------- 3. service worker update safety

function loadSw({failFile=null,fetchImpl=null,matchImpl=null}={}){
 const listeners={};
 const state={skipWaiting:0,deleted:[],claimed:0,cached:[],puts:[],globalMatches:[]};
 const makeCache=name=>({
  add:async file=>{if(file===failFile)throw Error('cache add failed: '+file);state.cached.push(file);},
  put:async req=>{state.puts.push(req);},
  match:async (req,opts)=>matchImpl?matchImpl(req,opts,name):undefined
 });
 const caches={
  open:async name=>makeCache(name),
  keys:async()=>['hsb-oral-studio-old','other-cache'],
  delete:async key=>{state.deleted.push(key);return true;},
  match:async (req,opts)=>{state.globalMatches.push(req);return matchImpl?matchImpl(req,opts):undefined;}
 };
 const self={
  location:{origin:'https://exam.test'},
  addEventListener:(type,fn)=>{(listeners[type]??=[]).push(fn);},
  skipWaiting:async()=>{state.skipWaiting++;},
  clients:{claim:async()=>{state.claimed++;}}
 };
 const context=vm.createContext({self,caches,URL,console,fetch:fetchImpl||(async()=>{throw Error('offline');})});
 vm.runInContext(swSource,context);
 return {listeners,state};
}

test('sw.js: install caches every core file and never calls skipWaiting()',async()=>{
 const {listeners,state}=loadSw();
 assert.ok(listeners.install?.length,'install listener exists');
 let promise;
 listeners.install[0]({waitUntil:p=>{promise=p;}});
 await promise;
 assert.equal(state.skipWaiting,0,'install must not activate a new version mid-exam');
 assert.ok(state.cached.includes('./index.html'));
 assert.ok(state.cached.includes('./app/app.js'));
 assert.ok(state.cached.includes('./app/backup.js'),'backup v2 module ships in the offline precache');
 assert.ok(state.cached.includes('./assets/komorebi-countryside.webp'),'the shared empty-state artwork is available offline');
 assert.ok(state.cached.length>=20,'every core FILES entry is cached');
 assert.ok(!swSource.includes('allSettled'),'install no longer swallows cache failures');
});

test('sw.js: install rejects when a core file fails to cache (no partial offline state)',async()=>{
 const {listeners,state}=loadSw({failFile:'./app/app.js'});
 let promise;
 listeners.install[0]({waitUntil:p=>{promise=p;}});
 await assert.rejects(promise,/cache add failed/);
 assert.equal(state.skipWaiting,0,'a failed install never activates');
});

test('sw.js: only an explicit SKIP_WAITING message calls skipWaiting()',async()=>{
 const {listeners,state}=loadSw();
 assert.ok(listeners.message?.length,'message listener exists');
 let promise;
 listeners.message[0]({data:{type:'SKIP_WAITING'},waitUntil:p=>{promise=p;}});
 await promise;
 assert.equal(state.skipWaiting,1);
 listeners.message[0]({data:{type:'PING'},waitUntil:()=>{throw Error('unexpected waitUntil');}});
 assert.equal(state.skipWaiting,1,'other messages never activate the waiting worker');
 assert.match(swSource,/event\.data\.type==='SKIP_WAITING'/);
});

test('sw.js: activate cleans stale caches and claims clients',async()=>{
 const {listeners,state}=loadSw();
 let promise;
 listeners.activate[0]({waitUntil:p=>{promise=p;}});
 await promise;
 assert.deepEqual(state.deleted,['hsb-oral-studio-old'],'only stale app caches are removed');
 assert.equal(state.claimed,1);
});

test('sw.js: core files and page shells are cache-first and never read a waiting cache',async()=>{
 const response={ok:true,type:'basic',clone:()=>({})};
 {
  const active={active:true};
  let fetched=0;
  const {listeners,state}=loadSw({fetchImpl:async()=>{fetched++;return response;},matchImpl:async(req,opts,name)=>name==='hsb-oral-studio-vdev-v19'?active:undefined});
  let respond;
  const request={method:'GET',url:'https://exam.test/app/app.js',mode:'cors',destination:'script'};
  listeners.fetch[0]({request,respondWith:p=>{respond=p;}});
  assert.strictEqual(await respond,active,'an active-cache hit wins while online');
  assert.equal(fetched,0,'cached core files do not wait on the network');
  assert.deepEqual(state.globalMatches,[],'the worker never searches other caches globally');
 }
 {
  const shell={cached:true};
  let fetched=0;
  const {listeners,state}=loadSw({fetchImpl:async()=>{fetched++;throw Error('network must not be used');},matchImpl:async(req,opts,name)=>
   name==='hsb-oral-studio-vdev-v19'&&String(req?.url||req).includes('/roulette.html')?shell:undefined});
  let respond;
  const request={method:'GET',url:'https://exam.test/roulette.html?course=HSB3102E&demo=1',mode:'navigate',destination:'document'};
  listeners.fetch[0]({request,respondWith:p=>{respond=p;}});
  assert.strictEqual(await respond,shell,'an online Roulette navigation uses its cached shell immediately');
  assert.equal(fetched,0,'a cached course navigation never waits on the network');
  assert.deepEqual(state.globalMatches,[],'cached navigation reads only the active cache');
 }
 {
  const shell={cached:true},waiting={stale:true};
  let fetched=0;
  const {listeners,state}=loadSw({fetchImpl:async()=>{fetched++;throw Error('offline');},matchImpl:async(req,opts,name)=>{
   if(name==='hsb-oral-studio-vdev-v19'&&(String(req?.url||req).includes('/index.html')||String(req?.url||req).includes('/roulette.html')))return shell;
   if(name==='hsb-oral-studio-waiting')return waiting;
  }});
  let respond;
  const request={method:'GET',url:'https://exam.test/roulette.html?course=HSB3102E&demo=1',mode:'navigate',destination:'document'};
  listeners.fetch[0]({request,respondWith:p=>{respond=p;}});
  assert.strictEqual(await respond,shell,'cached navigation uses the active cached shell even with query parameters');
  assert.equal(fetched,0,'the cached navigation does not attempt the network');
  assert.deepEqual(state.globalMatches,[],'a waiting cache cannot leak into navigation');
 }
 {
  const shell={cached:true},waiting={stale:true};
  let fetched=0;
  const {listeners,state}=loadSw({fetchImpl:async()=>{fetched++;throw Error('offline');},matchImpl:async(req,opts,name)=>{
   if(name==='hsb-oral-studio-vdev-v19'&&String(req?.url||req)==='https://exam.test/roulette.html')return shell;
   if(name==='hsb-oral-studio-waiting')return waiting;
  }});
  let respond;
  const request={method:'GET',url:'https://exam.test/roulette.html?course=HSB3102E&demo=1',mode:'navigate',destination:'document'};
  listeners.fetch[0]({request,respondWith:p=>{respond=p;}});
  assert.strictEqual(await respond,shell,'an active-cache miss falls back to the precached Roulette shell');
  assert.equal(fetched,1,'the fallback follows one offline network attempt');
  assert.deepEqual(state.globalMatches,[],'the waiting cache cannot fill a navigation miss');
 }
 {
  let fetched=0;
  const {listeners,state}=loadSw({fetchImpl:async()=>{fetched++;throw Error('offline');},matchImpl:async(req,opts,name)=>name==='hsb-oral-studio-waiting'?{stale:true}:undefined});
  let respond;
  const request={method:'GET',url:'https://exam.test/app/app.js',mode:'cors',destination:'script'};
  listeners.fetch[0]({request,respondWith:p=>{respond=p;}});
  assert.equal(await respond,undefined,'an active-cache miss cannot be filled by a waiting cache');
  assert.equal(fetched,1,'an active-cache miss tries the network');
  assert.deepEqual(state.globalMatches,[]);
 }
 {
  const network={network:true};
  const {listeners}=loadSw({fetchImpl:async()=>network,matchImpl:async()=>({stale:true})});
  let respond;
  const request={method:'GET',url:'https://exam.test/runtime-extra.js',mode:'cors',destination:'script'};
  listeners.fetch[0]({request,respondWith:p=>{respond=p;}});
  assert.strictEqual(await respond,network,'non-core runtime assets stay network-first');
 }
 {
  const cached={cached:true};
  const {listeners}=loadSw({fetchImpl:async()=>{throw Error('offline');},matchImpl:async(req,opts,name)=>name==='hsb-oral-studio-vdev-v19'?cached:undefined});
  let respond;
  const request={method:'GET',url:'https://exam.test/runtime-extra.js',mode:'cors',destination:'script'};
  listeners.fetch[0]({request,respondWith:p=>{respond=p;}});
  assert.strictEqual(await respond,cached,'non-core assets retain their offline fallback');
 }
});

test('app: update notice is explicit, visible/accessible and gated by live attempt state',()=>{
 assert.match(appSource,/const LIVE_ATTEMPT_STATUSES=\['IN_PROGRESS','READY','PAUSED'\];/);
 // Registration hooks: waiting worker, updatefound -> installed, controllerchange reload.
 assert.match(appSource,/if\(registration\.waiting\)showUpdateNotice\(registration\.waiting\);/);
 assert.match(appSource,/registration\.addEventListener\('updatefound'/);
 assert.match(appSource,/installing\.state==='installed'&&navigator\.serviceWorker\.controller/);
 assert.match(appSource,/navigator\.serviceWorker\.addEventListener\('controllerchange'/);
 assert.match(appSource,/location\.reload\(\)/);
 // SKIP_WAITING is sent only from the operator-confirmed apply handler.
 assert.equal((appSource.match(/postMessage\(\{type:'SKIP_WAITING'\}\)/g)||[]).length,1,'one explicit send site');
 const applySlice=appSource.slice(appSource.indexOf('function applyServiceWorkerUpdate(){'),appSource.indexOf('function showUpdateNotice('));
 assert.match(applySlice,/if\(!waitingWorker\|\|hasLiveAttempt\(\)\)return;/,'refuses to swap versions while an attempt is live');
 assert.match(applySlice,/waitingWorker\.postMessage\(\{type:'SKIP_WAITING'\}\);/);
 assert.ok(!appSource.includes('skipWaiting'),'the app never calls skipWaiting directly');
 assert.ok(!appSource.includes('registration.waiting.postMessage'),'no automatic activation message');
 assert.ok(!appSource.includes('installing.postMessage'),'no automatic message on updatefound');
 assert.match(appSource,/registerServiceWorker\(\);/,'boot delegates to the guarded registrar');
 assert.match(appSource,/if\(!\(?'serviceWorker' in navigator\)?\)return;/,'unavailable service workers never break boot');
 // Notice uses existing visible primitives with status semantics.
 const noticeSlice=appSource.slice(appSource.indexOf('function updateNoticeHTML(){'),appSource.indexOf('function dismissServiceWorkerUpdate('));
 assert.match(noticeSlice,/class="note /,'reuses the visible note primitive');
 assert.match(noticeSlice,/role="status" aria-live="polite"/,'announced to assistive tech');
 assert.match(noticeSlice,/btn\(tr\('Cập nhật ngay'\),'apply-update'/,'explicit apply button');
 assert.match(noticeSlice,/sau khi kết thúc hoặc đóng lượt thi/,'live-attempt copy explains the delay');
 assert.match(appSource,/if\(act==='apply-update'\)\{applyServiceWorkerUpdate\(\);return;\}/);
 assert.match(appSource,/if\(act==='dismiss-update'\)\{dismissServiceWorkerUpdate\(\);return;\}/);
});

test('app: apply/notice logic enforces attempt status and exposes the right actions',()=>{
 const start=appSource.indexOf('const LIVE_ATTEMPT_STATUSES=');
 const end=appSource.indexOf('function showUpdateNotice(');
 assert.ok(start>0&&end>start,'update helpers are contiguous and source-checkable');
 const snippet=appSource.slice(start,end);
 assert.match(snippet,/function updateNoticeHTML\(\)/);
 const factory=new Function('S','btn','h','render','tr',`
${snippet}
return {
 hasLiveAttempt,
 applyServiceWorkerUpdate,
 updateNoticeHTML,
 dismissServiceWorkerUpdate,
 setS(value){S=value;},
 setWaiting(value){waitingWorker=value;},
 getPending(){return pendingReload;}
};`);
 const messages=[];
 let renders=0;
 const api=factory(null,(text,act)=>`<button data-act="${act}">${text}</button>`,value=>String(value),()=>{renders++;},tr);

 assert.equal(api.hasLiveAttempt(),false,'no state means no live attempt');
 for(const status of ['IN_PROGRESS','READY','PAUSED']){
  api.setS({attempts:[{status}]});
  assert.equal(api.hasLiveAttempt(),true,`${status} counts as a live attempt`);
 }
 for(const status of ['PENDING','COMPLETED','ABSENT']){
  api.setS({attempts:[{status}]});
  assert.equal(api.hasLiveAttempt(),false,`${status} does not block the update`);
 }

 // With a live attempt: notice explains the delay and offers no apply button.
 api.setS({attempts:[{status:'IN_PROGRESS'}]});
 api.setWaiting({postMessage:message=>messages.push(message)});
 let html=api.updateNoticeHTML();
 assert.match(html,/data-update-notice="live"/);
 assert.match(html,/sau khi kết thúc hoặc đóng lượt thi/);
 assert.ok(!html.includes('apply-update'),'apply is not offered during a live attempt');
 api.applyServiceWorkerUpdate();
 assert.deepEqual(messages,[],'SKIP_WAITING is not sent while an attempt is live');
 assert.equal(api.getPending(),false,'no reload is armed while an attempt is live');

 // After the exam/closeout: the operator may apply explicitly.
 api.setS({attempts:[{status:'COMPLETED'}]});
 html=api.updateNoticeHTML();
 assert.match(html,/data-update-notice="ready"/);
 assert.match(html,/data-act="apply-update"/);
 assert.match(html,/data-act="dismiss-update"/);
 api.applyServiceWorkerUpdate();
 assert.deepEqual(messages,[{type:'SKIP_WAITING'}],'confirmation posts SKIP_WAITING once');
 assert.equal(api.getPending(),true,'reload is armed until controllerchange');

 // Dismissing hides the notice and leaves the worker waiting.
 api.dismissServiceWorkerUpdate();
 assert.equal(api.updateNoticeHTML(),'');
 assert.equal(renders,1,'dismiss re-renders the app without touching the worker');
});

// ---------------------------------------------------------------- server runtime proof

const freePort=()=>new Promise((resolve,reject)=>{
 const probe=createServer();
 probe.once('error',reject);
 probe.listen(0,'127.0.0.1',()=>{const {port}=probe.address();probe.close(()=>resolve(port));});
});
const waitFor=async(check,timeoutMs=10000)=>{
 const deadline=Date.now()+timeoutMs;
 while(Date.now()<deadline){
  if(check())return true;
  await new Promise(resolve=>setTimeout(resolve,25));
 }
 return false;
};

test('server runtime: loopback by default, no relay route, no secret injected into HTML',{timeout:20000},async()=>{
 const port=await freePort();
 const secret='runtime-shared-secret-0123456789';
 const env={...process.env,PORT:String(port),APP_TTS_TOKEN:secret};
 delete env.HOST;
 const child=spawn(process.execPath,['server.mjs'],{cwd:rootPath,env,stdio:['ignore','pipe','pipe']});
 let stdout='';
 child.stdout.setEncoding('utf8');
 child.stdout.on('data',chunk=>{stdout+=chunk;});
 try{
  const ready=await waitFor(()=>stdout.includes('listening on 127.0.0.1'));
  assert.ok(ready,`server did not report loopback binding (stdout: ${stdout})`);
  const page=await fetch(`http://127.0.0.1:${port}/index.html`);
  assert.equal(page.status,200);
   const artwork=await fetch(`http://127.0.0.1:${port}/assets/komorebi-countryside.webp`);
   assert.equal(artwork.status,200,'the original overview artwork is served');
   assert.equal(artwork.headers.get('content-type'),'image/webp','WebP artwork has its correct MIME type');
    assert.ok((await artwork.arrayBuffer()).byteLength>0,'the artwork response has a body');
  const html=await page.text();
  assert.ok(!/name="tts-token"/.test(html),'no token meta reaches the page even with APP_TTS_TOKEN set');
  assert.ok(!html.includes(secret),'the secret is never injected into HTML');
  assert.equal(page.headers.get('x-content-type-options'),'nosniff');
  const relayGet=await fetch(`http://127.0.0.1:${port}/api/projector-sync`);
  assert.equal(relayGet.status,404,'the relay route is gone');
  const relayPost=await fetch(`http://127.0.0.1:${port}/api/projector-sync`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'draw'})});
  assert.ok([404,405].includes(relayPost.status),'posting to the relay is refused');
 }finally{
  child.kill();
  await new Promise(resolve=>{
   if(child.exitCode!==null)return resolve();
   const timer=setTimeout(()=>{try{child.kill('SIGKILL');}catch{}resolve();},3000);
   child.once('exit',()=>{clearTimeout(timer);resolve();});
  });
 }
});
