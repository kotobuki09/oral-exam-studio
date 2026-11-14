import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as C from '../app/core.js';
import tts from '../netlify/functions/tts.mjs';

const TOKEN='test-shared-secret-0123456789';
const ttsRequest=(body,origin='https://exam.test')=>new Request('https://exam.test/.netlify/functions/tts',{method:'POST',headers:{'content-type':'application/json',origin,'x-app-token':TOKEN},body:JSON.stringify(body)});
// Every configured environment carries the shared secret: the proxy refuses to run at
// all without APP_TTS_TOKEN, so the token is part of the baseline configuration here.
const withEnv=(vars,fn)=>{const previous=globalThis.Netlify;globalThis.Netlify={env:{get:name=>name==='APP_TTS_TOKEN'?TOKEN:vars[name]}};return Promise.resolve(fn()).finally(()=>{if(previous===undefined)delete globalThis.Netlify;else globalThis.Netlify=previous;});};

test('TTS proxy validates method, origin, content type and input',async t=>{
 t.mock.method(globalThis,'fetch',async()=>{throw Error('should not reach upstream');});
 await withEnv({ELEVENLABS_API_KEY:'k'},async()=>{
  assert.equal((await tts(new Request('https://exam.test/.netlify/functions/tts',{method:'GET'}))).status,405);
  assert.equal((await tts(ttsRequest({input:'Xin chào'},'https://other.test'))).status,403);
  // A valid token is present so this still exercises the content-type check, not the gate.
  assert.equal((await tts(new Request('https://exam.test/.netlify/functions/tts',{method:'POST',headers:{'content-type':'text/plain',origin:'https://exam.test','x-app-token':TOKEN},body:'x'}))).status,415);
  assert.equal((await tts(ttsRequest({input:'x'}))).status,400);
  assert.equal((await tts(ttsRequest({input:'Xin chào',lang:'bad'}))).status,400);
  assert.equal((await tts(ttsRequest({input:'   '}))).status,400);
  // And the gate itself: no token, or a wrong one, is 401 before any validation runs.
  const noToken=new Request('https://exam.test/.netlify/functions/tts',{method:'POST',headers:{'content-type':'application/json',origin:'https://exam.test'},body:JSON.stringify({input:'Xin chào'})});
  assert.equal((await tts(noToken)).status,401);
  const wrongToken=new Request('https://exam.test/.netlify/functions/tts',{method:'POST',headers:{'content-type':'application/json',origin:'https://exam.test','x-app-token':'wrong-token-value'},body:JSON.stringify({input:'Xin chào'})});
  assert.equal((await tts(wrongToken)).status,401);
 });
 assert.equal(fetch.mock.callCount(),0);
});

test('TTS proxy returns 503 when no provider is configured',async t=>{
 t.mock.method(globalThis,'fetch',async()=>{throw Error('should not reach upstream');});
 await withEnv({},async()=>{assert.equal((await tts(ttsRequest({input:'Xin chào'}))).status,503);});
});

test('ElevenLabs is primary: Vietnamese uses turbo voice, English uses multilingual educator',async t=>{
 const calls=[];
 t.mock.method(globalThis,'fetch',async(url,options)=>{calls.push({url,body:JSON.parse(options.body),key:options.headers['xi-api-key']});return new Response(new Uint8Array([73,68,51]),{headers:{'content-type':'audio/mpeg'}});});
 await withEnv({ELEVENLABS_API_KEY:'test-only-key'},async()=>{
  const vi=await tts(ttsRequest({input:'Xin chào',lang:'vi'}));
  assert.equal(vi.status,200);assert.equal(vi.headers.get('x-tts-provider'),'elevenlabs');
  assert.equal(vi.headers.get('content-type'),'audio/mpeg');assert.equal(vi.headers.get('cache-control'),'no-store');
  assert.deepEqual([...new Uint8Array(await vi.arrayBuffer())],[73,68,51]);
  assert.equal(calls[0].url,'https://api.elevenlabs.io/v1/text-to-speech/XxwGhIjVPkwYIwypAcLL?output_format=mp3_44100_128');
  assert.equal(calls[0].key,'test-only-key');assert.equal(calls[0].body.model_id,'eleven_turbo_v2_5');assert.equal(calls[0].body.language_code,'vi');assert.equal(calls[0].body.text,'Xin chào');
  const en=await tts(ttsRequest({input:'Explain photosynthesis.',lang:'en'}));
  assert.equal(en.status,200);assert.equal(en.headers.get('x-tts-provider'),'elevenlabs');
  assert.equal(calls[1].url,'https://api.elevenlabs.io/v1/text-to-speech/Xb7hH8MSUJpSbSDYk0k2?output_format=mp3_44100_128');
  assert.equal(calls[1].body.model_id,'eleven_multilingual_v2');assert.equal(calls[1].body.language_code,undefined);
 });
 assert.equal(fetch.mock.callCount(),2);
});

test('Mistral is used when ElevenLabs is unconfigured',async t=>{
 t.mock.method(globalThis,'fetch',async(url,options)=>{
  assert.equal(url,'https://api.mistral.ai/v1/audio/speech');
  assert.equal(options.headers.Authorization,'Bearer mistral-key');
  assert.deepEqual(JSON.parse(options.body),{model:'voxtral-mini-tts-3-0',voice_id:'gb_jane_neutral',response_format:'mp3',input:'Xin chào'});
  return new Response(JSON.stringify({audio_data:Buffer.from([73,68,51]).toString('base64')}),{headers:{'content-type':'application/json'}});
 });
 await withEnv({MISTRAL_API_KEY:'mistral-key'},async()=>{
  const r=await tts(ttsRequest({input:'Xin chào',lang:'vi'}));
  assert.equal(r.status,200);assert.equal(r.headers.get('x-tts-provider'),'mistral');
  assert.deepEqual([...new Uint8Array(await r.arrayBuffer())],[73,68,51]);
 });
 assert.equal(fetch.mock.callCount(),1);
});

test('Mistral backs up a failing ElevenLabs without leaking upstream detail',async t=>{
 let n=0;
 t.mock.method(globalThis,'fetch',async(url)=>{
  n++;
  if(url.startsWith('https://api.elevenlabs.io'))return new Response('private eleven detail',{status:401});
  assert.equal(url,'https://api.mistral.ai/v1/audio/speech');
  return new Response(JSON.stringify({audio_data:Buffer.from([73,68,51]).toString('base64')}),{headers:{'content-type':'application/json'}});
 });
 await withEnv({ELEVENLABS_API_KEY:'k',MISTRAL_API_KEY:'m'},async()=>{
  const r=await tts(ttsRequest({input:'Xin chào'}));
  assert.equal(r.status,200);assert.equal(r.headers.get('x-tts-provider'),'mistral');
 });
 assert.equal(n,2);
});

test('TTS proxy returns 502 when every configured provider fails',async t=>{
 t.mock.method(globalThis,'fetch',async()=>new Response('private upstream detail',{status:500}));
 await withEnv({ELEVENLABS_API_KEY:'k',MISTRAL_API_KEY:'m'},async()=>{
  const r=await tts(ttsRequest({input:'Xin chào'}));
  assert.equal(r.status,502);assert.deepEqual(await r.json(),{error:'tts_upstream_unavailable'});
 });
});

test('ElevenLabs invalid audio payload is rejected',async t=>{
 t.mock.method(globalThis,'fetch',async()=>new Response('{}',{headers:{'content-type':'application/json'}}));
 await withEnv({ELEVENLABS_API_KEY:'k'},async()=>{assert.equal((await tts(ttsRequest({input:'Xin chào'}))).status,502);});
});
const bank=JSON.parse(readFileSync(new URL('../data/demo-bank.json',import.meta.url))).questions;
const exam={id:'e',name:'Public demo',class_name:'DEMO',lectures:[1,2,3,4,5,6,7,8],difficulty:['standard'],time_limit_seconds:120,allow_reuse:false,allow_same_lecture:false,integrated:false};
const init=()=>({settings:{examiner:'QA'},questions:C.clone(bank).map(q=>({...q,review_status:'APPROVED'})),students:Array.from({length:20},(_,i)=>({student_id:'D'+i,full_name:'Practice '+i,class_name:'DEMO'})),exams:[exam],attempts:[],audit:[]});
test('public bank has only clearly marked demo questions',()=>{assert.equal(bank.length,80);for(const q of bank){assert.ok(q.id.startsWith('DEMO-'));assert.match(q.prompt_en,/PRACTICE ONLY/);assert.deepEqual(C.validateQuestion(q,true),[]);}assert.equal(new Set(bank.map(q=>q.family_id)).size,80)});
test('real bank is never in build manifest',()=>{const source=readFileSync(new URL('../tools/build.mjs',import.meta.url),'utf8');assert.ok(!source.includes("'question-bank.json'"));});
test('question pairs are balanced by group, different lectures, different family',()=>{const s=init();for(let i=0;i<20;i++){const a=C.createAttempt(s,'e','D'+i);C.drawPair(s,a.id);const [x,y]=C.activeAssignments(a);assert.equal(x.snapshot.question_group,'A');assert.equal(y.snapshot.question_group,'B');assert.notDeepEqual(x.snapshot.lecture_ids,y.snapshot.lecture_ids);assert.notEqual(x.snapshot.family_id,y.snapshot.family_id);}});
test('student results survive a sample round trip',()=>{const s=init(),a=C.createAttempt(s,'e','D0');C.drawPair(s,a.id);const [x,y]=C.activeAssignments(a);C.saveGrade(s,a.id,x.id,[2,2,1],'Practice',a.revision);C.revealSecond(s,a.id);C.saveGrade(s,a.id,y.id,[2,1,0.5],'Practice',a.revision);C.completeAttempt(s,a.id);assert.equal(C.activeAssignments(a).reduce((n,q)=>n+q.scores.reduce((v,w)=>v+w,0),0),8.5);});
test('CSV formula injection is neutralized',()=>{assert.equal(C.safeCell('=1+1'),"'=1+1");});