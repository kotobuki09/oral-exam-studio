import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
 projectorChannelName,projectorStateKey,scopeProjectorDTO,projectorHref,isProjectorScope,projectorMode
} from '../app/projector-sync.js';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('projector channels and storage are isolated by course and mode',()=>{
 assert.equal(projectorMode('?demo=1'),'demo');
 assert.equal(projectorMode('?demo=0'),'real');
 assert.equal(projectorMode(''),'real');
 assert.equal(projectorChannelName('HSB3102E','demo'),'oral-exam-projector-sync-HSB3102E-demo');
 assert.equal(projectorStateKey('HSB3102E','demo'),'oral-exam-projector-state-HSB3102E-demo');
 assert.equal(projectorStateKey('HSB3102E','real'),'oral-exam-projector-state-HSB3102E-real');
 assert.equal(projectorStateKey('DEMO','demo'),'oral-exam-projector-state-DEMO-demo');
 assert.notEqual(projectorChannelName('HSB3102E','demo'),projectorChannelName('HSB3102E','real'));
 assert.notEqual(projectorChannelName('HSB3102E','demo'),projectorChannelName('DEMO','demo'));
});

test('projector does not import the database or question bank',()=>{
 const projector=read('app/projector.js'),sync=read('app/projector-sync.js');
 assert.match(projector,/const mode=projectorMode\(location\.search\);/,'Projector derives mode without loading the database');
 for(const [name,source] of [['projector',projector],['projector-sync',sync]]){
  assert.doesNotMatch(source,/from ['"]\.\/(?:db|core)\.js['"]/,name+' stays independent of db.js and core.js');
 }
});

test('projector scope metadata and URLs retain course and mode',()=>{
 const previousLocation=globalThis.location;
 globalThis.location={href:'https://exam.test/index.html'};
 try{
 const dto=scopeProjectorDTO({type:'question',question_id:'Q1'},{courseId:'HSB3102E',mode:'demo'});
 assert.equal(dto.projector_scope,'HSB3102E::demo');
 const href=projectorHref({courseId:'HSB3102E',mode:'demo',token:'screen-1'});
 const url=new URL(href,'https://exam.test/projector.html');
 assert.equal(url.pathname,'/projector.html');
 assert.equal(url.searchParams.get('course'),'HSB3102E');
 assert.equal(url.searchParams.get('demo'),'1');
 assert.equal(url.hash,'#screen-1');
 assert.ok(!projectorHref({courseId:'DEMO',mode:'real',token:''}).includes('course='));
 assert.ok(!projectorHref({courseId:'HSB3102E',mode:'real',token:''}).includes('demo=1'));
 }finally{
  if(previousLocation===undefined)delete globalThis.location;else globalThis.location=previousLocation;
 }
});

test('Studio, Roulette and Projector use the scoped synchronization helpers',()=>{
 const app=read('app/app.js'),roulette=read('app/roulette.js'),projector=read('app/projector.js');
 for(const [name,source] of [['app',app],['roulette',roulette],['projector',projector]]){
  assert.match(source,/from '\.\/projector-sync\.js';/,name+' imports the shared scope helper');
 }
 assert.match(app,/projectorChannelName\(COURSE_ID,mode\)/);
 assert.match(app,/projectorStateKey\(COURSE_ID,mode\)/);
 assert.match(app,/if\(sharedProjectorChannel\)sharedProjectorChannel\.postMessage\(dto\);/);
 assert.match(app,/localStorage\.setItem\(SHARED_PROJECTOR_STATE_KEY,JSON\.stringify\(dto\)\)/);
 assert.match(roulette,/projSync\?\.postMessage\(dto\);/);
 assert.match(roulette,/projSync\?\.postMessage\(rollCue\);/);
 assert.match(roulette,/if\(projSync\)projSync\.onmessage/);
});

test('projector boot never rehydrates a persisted question and filters other scopes',()=>{
 const projector=read('app/projector.js');
 const boot=projector.slice(projector.indexOf('let payload=(()=>{'),projector.indexOf('let lastKey='));
 assert.ok(!/localStorage\.getItem/.test(boot),'boot must not read the persisted live question');
 assert.match(boot,/if\(token\)return \{type:'waiting'\};/,'token-linked projector starts on standby');
 assert.match(boot,/return \{\.\.\.PREVIEW_QUESTION\};/,'direct projector starts with the built-in preview');
 assert.match(projector,/from '\.\/projector-sync\.js';/);
 assert.equal(isProjectorScope({projector_scope:'HSB3102E::real'},'HSB3102E','real'),true);
 assert.equal(isProjectorScope({projector_scope:'HSB3102E::demo'},'HSB3102E','real'),false);
 assert.match(projector,/if\(!isProjectorScope\(d,COURSE_ID,mode\)\)return;/);
 assert.match(projector,/if\(e\.key===PROJ_STATE_KEY&&e\.newValue\)/);
 const draw=projector.slice(projector.indexOf('function localDrawDTO('),projector.indexOf('function drawDirectOnProjector('));
 assert.ok(draw.length>0,'local preview draw exists');
 assert.ok(!/localStorage\.getItem/.test(draw),'local draw cannot resurrect a persisted student question');
 assert.match(projector,/function localDrawDTO\(\)\{\s*return payload\?\.type==='question'\?payload:PREVIEW_QUESTION;/);
});
