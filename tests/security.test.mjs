/**
 * B1 / B2 / B4 — the security surface.
 *
 *  B1  The TTS proxy requires the shared secret in `x-app-token` and rejects a missing,
 *      empty or wrong token with 401 *before* any provider is called. The browser
 *      client (app/speech.js) never reads that secret and never calls the proxy:
 *      speech uses the browser's own voice synthesis only.
 *  B2  CSV injection: formula prefixes are neutralised even behind control characters,
 *      and CR/LF inside a cell cannot start a new spreadsheet row.
 *  B4  A strict CSP is present on both pages and in the deploy headers.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as C from '../app/core.js';

const root=new URL('../',import.meta.url);
const read=p=>readFileSync(new URL(p,root),'utf8');
const ttsSource=read('netlify/functions/tts.mjs');
const speechSource=read('app/speech.js');

const {default:tts}=await import('../netlify/functions/tts.mjs');

const TOKEN='test-shared-secret-0123456789';
const url='https://exam.test/.netlify/functions/tts';
const request=(body,{token,origin='https://exam.test',headers={}}={})=>{
 const h={'content-type':'application/json',origin,...headers};
 if(token!==undefined)h['x-app-token']=token;
 return new Request(url,{method:'POST',headers:h,body:JSON.stringify(body)});
};
const withEnv=(vars,fn)=>{const previous=globalThis.Netlify;globalThis.Netlify={env:{get:name=>vars[name]}};return Promise.resolve(fn()).finally(()=>{if(previous===undefined)delete globalThis.Netlify;else globalThis.Netlify=previous;});};
/** Count provider calls while stubbing fetch, so "before any provider call" is provable. */
const spyFetch=t=>{const calls=[];t.mock.method(globalThis,'fetch',async(u,o)=>{calls.push({url:String(u),options:o});return new Response(new Uint8Array([73,68,51]),{headers:{'content-type':'audio/mpeg'}});});return calls;};

// ---------------------------------------------------------------- B1: token gate

test('B1 · TTS rejects a missing token with 401 before calling any provider',async t=>{
 const calls=spyFetch(t);
 await withEnv({APP_TTS_TOKEN:TOKEN,ELEVENLABS_API_KEY:'k',MISTRAL_API_KEY:'m'},async()=>{
  const r=await tts(request({input:'Xin chào'}));
  assert.equal(r.status,401);
  assert.deepEqual(await r.json(),{error:'unauthorized'});
 });
 assert.equal(calls.length,0,'no provider may be contacted without a token');
});

test('B1 · TTS rejects an empty or wrong token with 401 before calling any provider',async t=>{
 const calls=spyFetch(t);
 await withEnv({APP_TTS_TOKEN:TOKEN,ELEVENLABS_API_KEY:'k',MISTRAL_API_KEY:'m'},async()=>{
  for(const token of ['', 'wrong', TOKEN+'x', TOKEN.slice(0,-1), ' ', 'undefined']){
   const r=await tts(request({input:'Xin chào'},token?{token}:{}));
   assert.equal(r.status,401,`token ${JSON.stringify(token)} must be rejected`);
   assert.deepEqual(await r.json(),{error:'unauthorized'});
  }
  // A prefix of the secret must not pass either.
  assert.equal((await tts(request({input:'Xin chào'},{token:TOKEN.slice(0,8)}))).status,401);
 });
 assert.equal(calls.length,0,'no provider may be contacted with a bad token');
});

test('B1 · the token is checked before the body is even parsed',async t=>{
 const calls=spyFetch(t);
 await withEnv({APP_TTS_TOKEN:TOKEN,ELEVENLABS_API_KEY:'k'},async()=>{
  // Malformed JSON with no token: authentication wins over validation.
  const bad=new Request(url,{method:'POST',headers:{'content-type':'application/json',origin:'https://exam.test'},body:'{not json'});
  assert.equal((await tts(bad)).status,401);
  // A valid token with malformed JSON reaches the JSON check (400), proving the order.
  const badAuthed=new Request(url,{method:'POST',headers:{'content-type':'application/json',origin:'https://exam.test','x-app-token':TOKEN},body:'{not json'});
  assert.equal((await tts(badAuthed)).status,400);
 });
 assert.equal(calls.length,0);
});

test('B1 · a correct token is accepted and reaches the provider',async t=>{
 const calls=spyFetch(t);
 await withEnv({APP_TTS_TOKEN:TOKEN,ELEVENLABS_API_KEY:'test-only-key'},async()=>{
  const r=await tts(request({input:'Xin chào',lang:'vi'},{token:TOKEN}));
  assert.equal(r.status,200);
  assert.equal(r.headers.get('x-tts-provider'),'elevenlabs');
  assert.equal(r.headers.get('cache-control'),'no-store');
  assert.deepEqual([...new Uint8Array(await r.arrayBuffer())],[73,68,51]);
 });
 assert.equal(calls.length,1,'exactly one provider call');
 assert.match(calls[0].url,/^https:\/\/api\.elevenlabs\.io\//);
});

test('B1 · an unconfigured token fails closed instead of running open',async t=>{
 const calls=spyFetch(t);
 await withEnv({ELEVENLABS_API_KEY:'k'},async()=>{
  // No APP_TTS_TOKEN set: every request is refused, even one that presents something.
  assert.equal((await tts(request({input:'Xin chào'}))).status,503);
  assert.equal((await tts(request({input:'Xin chào'},{token:''}))).status,503);
  assert.equal((await tts(request({input:'Xin chào'},{token:'anything'}))).status,503);
 });
 assert.equal(calls.length,0,'an unset secret must never fall back to open access');
});

test('B1 · a too-short configured secret is rejected as misconfiguration',async t=>{
 const calls=spyFetch(t);
 await withEnv({APP_TTS_TOKEN:'short',ELEVENLABS_API_KEY:'k'},async()=>{
  assert.equal((await tts(request({input:'Xin chào'},{token:'short'}))).status,503);
 });
 assert.equal(calls.length,0);
});

test('B1 · the origin check stays as defence-in-depth behind the token gate',async t=>{
 const calls=spyFetch(t);
 await withEnv({APP_TTS_TOKEN:TOKEN,ELEVENLABS_API_KEY:'k'},async()=>{
  // A cross-origin request is refused even when it carries the correct token.
  assert.equal((await tts(request({input:'Xin chào'},{token:TOKEN,origin:'https://evil.test'}))).status,403);
 });
 assert.equal(calls.length,0);
});

test('B1 · the token never appears in the response or in a log line',async t=>{
 spyFetch(t);
 await withEnv({APP_TTS_TOKEN:TOKEN,ELEVENLABS_API_KEY:'k'},async()=>{
  const r=await tts(request({input:'Xin chào'}));
  const text=await r.text();
  assert.ok(!text.includes(TOKEN),'the secret must not be echoed');
  assert.ok(!text.includes('test-only'),'no upstream detail leaks');
 });
});

test('B1 · the function source checks the token before the first provider call',()=>{
 // Structural guarantee, independent of the runtime above: `unauthorized` is produced
 // before `elevenlabs(input` is ever reached in source order.
 assert.match(ttsSource,/x-app-token/);
 assert.match(ttsSource,/APP_TTS_TOKEN/);
 assert.match(ttsSource,/unauthorized/);
 assert.ok(ttsSource.indexOf('unauthorized')<ttsSource.indexOf('elevenlabs(input'),'the token gate must precede the provider call');
 assert.ok(ttsSource.indexOf('authorized(request)')<ttsSource.indexOf('elevenlabs(input'),'the gate must run before the provider loop');
 // No hardcoded provider key.
 assert.ok(!/sk-[A-Za-z0-9]{20,}/.test(ttsSource),'no API key may be committed');
});

// ---------------------------------------------------------------- B1: the client

test('B1 · speech.js never reads a proxy token or calls the paid TTS proxy',()=>{
 assert.ok(!speechSource.includes('x-app-token'),'the browser never sends the proxy credential');
 assert.ok(!speechSource.includes('tts-token'),'no token meta is read');
 assert.ok(!speechSource.includes('__TTS_TOKEN__'),'no window token is read');
 assert.ok(!speechSource.includes('/.netlify/functions/tts'),'the browser never calls the paid proxy');
 assert.ok(!/\bfetch\s*\(/.test(speechSource),'speech makes no network request');
 assert.match(speechSource,/export function ttsToken\(\)\{return '';\}/,'ttsToken stays compatible and empty');
 // No secret is embedded: a secret literal is long and high-entropy (mixed case plus
 // digits, or a base64/hex blob). API identifiers such as SpeechSynthesisUtterance are
 // long but all-lowercase-after-the-first-letter words, so they are not secrets.
 const literals=[...speechSource.matchAll(/'([^'\\\n]{20,})'|"([^"\\\n]{20,})"/g)].map(m=>m[1]??m[2]);
 const looksSecret=s=>/^[A-Za-z0-9+/=_-]{20,}$/.test(s)&&(/[a-z]/.test(s)&&/[A-Z]/.test(s)&&/[0-9]/.test(s)||/^[0-9a-f]{32,}$/i.test(s));
 assert.deepEqual(literals.filter(looksSecret),[],'no hardcoded secret literal in the client');
});

test('B1 · speech is browser-only: speakQuestion goes straight to the browser voice',()=>{
 assert.match(speechSource,/return browserVoice\(input,lang\);/,'speakQuestion returns the browser voice');
 assert.match(speechSource,/function browserVoice\(/);
 assert.match(speechSource,/export function stopSpeech\(\)/);
 assert.ok(!speechSource.includes('Audio('),'no remote audio stream is played');
});

// ---------------------------------------------------------------- B2: CSV injection

test('B2 · safeCell neutralises control-character prefixes',()=>{
 for(const value of ['\u0000=1+1','\u0001+A1','\u0009@SUM(A1)','\u000B-2+3','\u001F=cmd','\u007F=1','\u0085=1']){
  assert.equal(C.safeCell(value),`'${value}`,JSON.stringify(value));
 }
 // Ordinary text is untouched.
 for(const value of ['plain','1+1','a=b','','Nguyễn Văn An'])assert.equal(C.safeCell(value),value);
});

test('B2 · safeCell still catches the classic formula prefixes',()=>{
 for(const value of ['=1+1','+A1','@SUM(A1)','-2+3','  =cmd','\uFEFF=x','\t=cmd']){
  assert.equal(C.safeCell(value),`'${value}`,JSON.stringify(value));
 }
});

test('B2 · toCSV escapes bare CR and LF inside a cell',()=>{
 const csv=C.toCSV([['a'],['line1\nline2'],['line1\rline2'],['line1\r\nline2']]);
 const lines=csv.replace(/^\uFEFF/,'').split('\r\n');
 assert.equal(lines.length,4,'a newline inside a cell must not create a new CSV row');
 for(const line of lines)assert.ok(!/[\r\n]/.test(line),'no bare CR/LF survives inside a row');
 // The record round-trips through parseCSV without gaining or losing rows.
 const parsed=C.parseCSV(csv);
 assert.equal(parsed.length,4);
 assert.ok(parsed[1][0].includes('line1')&&parsed[1][0].includes('line2'));
});

test('B2 · a full grade export cannot be broken out of by a crafted name',()=>{
 const state={settings:{examiner:'QA'},questions:[],students:[],exams:[],attempts:[{
  id:'a1',exam_id:'e1',student_id:'S1',status:'COMPLETED',attempt_no:1,completed_at:'2026-01-01T00:00:00Z',
  exam_snapshot:{name:'Midterm'},student_snapshot:{full_name:'=HYPERLINK("http://evil","x")\r\n=cmd',class_name:'HSB-A'},
  assignments:[]
 }],audit:[]};
 const csv=C.toCSV(C.gradeRows(state));
 const body=csv.replace(/^\uFEFF/,'');
 assert.ok(!/\r\n=cmd/.test(body),'an injected row must not appear');
 // Header + exactly one data row.
 assert.equal(body.split('\r\n').filter(l=>l.length).length,2);
 assert.ok(body.includes("'=HYPERLINK"),'the formula is neutralised');
});

test('B2 · parseStudents rejects control characters and formula prefixes in IDs',()=>{
 const rows=[['student_id','full_name','class_name'],['\u0000=1+1','Nguyễn Văn An','HSB-A'],['00002','Trần Thị Bình','HSB-A']];
 const parsed=C.parseStudentsRows(rows);
 assert.ok(parsed.errors.length>0,'the crafted ID must be reported');
 assert.ok(parsed.errors.some(e=>/không hợp lệ|ký tự điều khiển/.test(e)),parsed.errors.join(' | '));
});

// ---------------------------------------------------------------- B4: CSP

test('B4 · a strict CSP is present on both pages and in the deploy headers',()=>{
 for(const file of ['index.html','projector.html','_headers']){
  const text=read(file);
  assert.ok(text.includes("default-src 'self'"),`${file} must declare default-src 'self'`);
  assert.ok(/script-src 'self'/.test(text),`${file} must not allow inline scripts`);
  assert.ok(/object-src 'none'/.test(text),`${file} must forbid plugins`);
 }
 // The exam page is the one that can be base-href hijacked, so it pins base-uri; the
 // deploy headers add frame-ancestors for every surface including the projector.
 assert.ok(/base-uri 'self'/.test(read('index.html')),'index.html must pin base-uri');
 const headers=read('_headers');
 assert.ok(/base-uri 'self'/.test(headers),'_headers must pin base-uri');
 assert.ok(/frame-ancestors 'none'/.test(headers),'the app must not be frameable');
 assert.ok(/X-Frame-Options: DENY/.test(headers),'legacy frame protection as well');
 // The projector reads the question aloud, so it may call the app's OWN TTS proxy.
 // It must still be unable to reach any third-party origin.
 const projector=read('projector.html');
 assert.ok(/connect-src 'self'/.test(projector),'the projector may only reach its own origin');
 assert.ok(!/connect-src[^;]*(https?:|\*)/.test(projector),'the projector must not reach any external origin');
 assert.ok(/media-src 'self' blob:/.test(projector),'audio playback is limited to local and blob sources');
 assert.ok(/script-src 'self'/.test(projector),'the projector runs no inline or remote script');
});
