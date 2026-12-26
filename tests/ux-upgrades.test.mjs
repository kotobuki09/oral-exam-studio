import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {quickQuestionFromText,summarizeGrades,studentExamStatus,validateQuestion} from '../app/core.js';
import * as core from '../app/core.js';
import {DEFAULT_COURSE,courseDisplayLabel} from '../app/courses.js';
import {tr,trf,langLabel,langCode} from '../app/i18n.js';

test('quickQuestionFromText creates an immediately usable, schema-valid question',()=>{
 const qVi=quickQuestionFromText('Trình bày sự khác nhau giữa khóa chính và khóa ngoại?',{lecture:3,topic:'CSDL',time:150,examiner:'Cô Lan'});
 assert.equal(qVi.review_status,'APPROVED');
 assert.equal(qVi.question_group,'ALL');
 assert.deepEqual(qVi.lecture_ids,[3]);
 assert.equal(qVi.topic_vi,'CSDL');
 assert.equal(qVi.time_limit_seconds,150);
 assert.equal(qVi.prompt_vi,'Trình bày sự khác nhau giữa khóa chính và khóa ngoại?');
 assert.equal(qVi.approved_by,'Cô Lan');
 assert.deepEqual(validateQuestion(qVi,false),[]);

 const qEn=quickQuestionFromText('Explain ACID properties with an example.');
 assert.equal(qEn.prompt_en,'Explain ACID properties with an example.');
 assert.equal(qEn.prompt_vi,'');
 assert.deepEqual(validateQuestion(qEn,false),[]);

 assert.throws(()=>quickQuestionFromText('  '));
});

test('summarizeGrades computes accurate stats, bins, and pass rate',()=>{
 const empty=summarizeGrades([]);
 assert.equal(empty.count,0);
 assert.equal(empty.avg,null);
 assert.deepEqual(empty.bins,[0,0,0,0,0]);

 const stats=summarizeGrades([3.5,5,7.25,8.5,10]);
 assert.equal(stats.count,5);
 assert.equal(stats.min,3.5);
 assert.equal(stats.max,10);
 assert.equal(stats.passCount,4);
 assert.equal(stats.passRate,80);
 assert.equal(Number(stats.avg.toFixed(2)),6.85);
 assert.deepEqual(stats.bins,[0,1,1,1,2]);
});

test('studentExamStatus resolves latest status, completed score, and attempt counts',()=>{
 const attempts=[
  {id:'a1',exam_id:'e1',student_id:'S1',attempt_no:1,status:'ABSENT',assignments:[]},
  {id:'a2',exam_id:'e1',student_id:'S1',attempt_no:2,status:'COMPLETED',assignments:[
   {slot:1,active:true,scores:[2,1.5,1],snapshot:{rubric:[{max:2},{max:2},{max:1}]}},
   {slot:2,active:true,scores:[2,2,0.5],snapshot:{rubric:[{max:2},{max:2},{max:1}]}}
  ]}
 ];
 assert.deepEqual(studentExamStatus('S1',attempts),{status:'COMPLETED',score:9,completedCount:1,attemptId:'a2'});
 assert.deepEqual(studentExamStatus('S2',attempts),{status:'PENDING',score:null,completedCount:0,attemptId:''});
});

test('UX polish · no native confirm(), no double-escaped toast, compact course option, neutral theatre defaults',()=>{
 const appJs=readFileSync(new URL('../app/app.js',import.meta.url),'utf8');
 const casinoJs=readFileSync(new URL('../app/casino-roll.js',import.meta.url),'utf8');
 const rouletteJs=readFileSync(new URL('../app/roulette.js',import.meta.url),'utf8');
 assert.equal(/\bconfirm\(/.test(appJs),false);
 assert.equal(/toast\(`Chuyển sang \$\{h\(/.test(appJs),false);
 assert.equal(courseDisplayLabel(DEFAULT_COURSE,'real').option,'Mặc định · Chính thức');
 assert.equal(/HSB3102E/.test(casinoJs),false);
 assert.equal(rouletteJs.includes('class="m-hanko"'),false,'Roulette has no decorative answer seal');
 assert.equal(casinoJs.includes('class="c9-stage-kicker"'),false,'Casino has no decorative stage kicker');
 assert.equal(casinoJs.includes('class="m-hanko"'),false,'Casino has no redundant stage seal');
});

function commandPaletteHarness(){
 const appJs=readFileSync(new URL('../app/app.js',import.meta.url),'utf8');
 const renderStart=appJs.indexOf('function buildCommandItems(');
 const openStart=appJs.indexOf('function openCommands(){');
 const openEnd=appJs.indexOf('window.addEventListener(\'keydown\'',openStart);
 assert.ok(renderStart>=0&&openStart>renderStart&&openEnd>openStart,'command palette helpers are source-checkable');
 const source=appJs.slice(renderStart,openEnd);
 const elements=new Map();
 const element=id=>elements.get(id);
 const input={
  value:'',listeners:{},attributes:{},
  setAttribute(name,value){this.attributes[name]=value;},
  removeAttribute(name){delete this.attributes[name];},
  addEventListener(type,fn){(this.listeners[type]??=[]).push(fn);},
  focus(){this.focused=true;}
 };
 const host={innerHTML:''};
 elements.set('#cmd-search',input);
 elements.set('#cmd-results',host);
 const dialog={open:false,closed:0,classList:{add(){}},close(){this.open=false;this.closed++;}};
 const clicks=[];
 const findElement=selector=>{
  if(elements.has(selector))return element(selector);
  const match=/^#cmd-results \[data-cmd-idx="(\d+)"\]$/.exec(selector);
  if(!match)return undefined;
  const index=Number(match[1]);
  const button=(host.innerHTML.match(/<button\b[^>]*>/g)||[]).find(tag=>
   tag.includes(`id="cmd-option-${index}"`)&&tag.includes(`data-cmd-idx="${index}"`));
  if(!button)return undefined;
  const dataset=Object.fromEntries([...button.matchAll(/\b(data-[a-z-]+)="([^"]*)"/g)].map(([,name,value])=>
   [name.slice(5).replace(/-([a-z])/g,(_,letter)=>letter.toUpperCase()),value]));
  return {dataset,scrollIntoView(){}};
 };
 const document={
  querySelector:findElement,
  querySelectorAll(selector){
   if(selector!=='#cmd-results [data-cmd-idx]')throw Error('Unexpected selector '+selector);
    return [...host.innerHTML.matchAll(/\bdata-cmd-idx="(\d+)"/g)].map(match=>findElement(`#cmd-results [data-cmd-idx="${match[1]}"]`));
  }
 };
 const options=new Map([
  ['S',{students:[],exams:[],questions:[]}],
  ['$',document.querySelector],
  ['h',value=>String(value??'')],
  ['ico',()=>''],
  ['getTheme',()=> 'light'],
  ['C',{...core,normalize:value=>String(value??'').toLowerCase()}],
  ['dialog',dialog],
  ['document',document],
  ['modal',(title,body)=>{dialog.html=body;dialog.open=true;}],
  ['setTimeout',fn=>fn()],
  ['action',async(act,target)=>{clicks.push({act,target});}],
  ['toast',(message,error)=>clicks.push({message,error})],
  ['tr',tr],
  ['trf',trf],
  ['langLabel',langLabel],
  ['langCode',langCode]
 ]);
 const api=new Function(...options.keys(),`let cmdQuery='';let cmdActiveIdx=0;\n${source}\nreturn {renderCommandResults,openCommands,setQuery(value){cmdQuery=value;cmdActiveIdx=0;},getActive(){return cmdActiveIdx;},getResultCount(){return document.querySelectorAll('#cmd-results [data-cmd-idx]').length;}};`)(...options.values());
 const dispatch=(key)=>{
  const event={key,prevented:false,preventDefault(){this.prevented=true;}};
  for(const listener of input.listeners.keydown||[])listener(event);
  return event;
 };
 return {api,dialog,host,input,clicks,dispatch};
}

test('command palette exposes stable option IDs and tracks the active descendant',()=>{
 const {api,host,input}=commandPaletteHarness();
 api.renderCommandResults();
 const ids=[...host.innerHTML.matchAll(/<button\b[^>]*\bid="([^"]+)"/g)].map(match=>match[1]);
 assert.ok(ids.length>=16,'navigation and quick actions are rendered');
 assert.equal(new Set(ids).size,ids.length,'result IDs are unique and stable for their indexes');
 ids.forEach((id,index)=>assert.equal(id,`cmd-option-${index}`));
 assert.equal((host.innerHTML.match(/role="option"/g)||[]).length,ids.length,'every result has option semantics');
 assert.equal((host.innerHTML.match(/aria-selected="true"/g)||[]).length,1,'only the active option is selected');
 assert.equal(input.attributes['aria-activedescendant'],'cmd-option-0');
 api.renderCommandResults();
 assert.equal(input.attributes['aria-activedescendant'],'cmd-option-0','re-rendering keeps the active ID stable');
});

test('command palette keeps Arrow, Enter and Escape behavior and clears empty active descendants',async()=>{
 const {api,host,input,dialog,clicks,dispatch}=commandPaletteHarness();
 api.openCommands();
 assert.match(dialog.html,/<input\b[^>]*\brole="combobox"/);
 assert.match(dialog.html,/<input\b[^>]*\baria-expanded="true"/);
 assert.match(dialog.html,/<input\b[^>]*\baria-controls="cmd-results"/);
 assert.match(dialog.html,/<input\b[^>]*\baria-autocomplete="list"/);
 assert.match(dialog.html,/<input\b[^>]*\baria-haspopup="listbox"/);
 assert.match(dialog.html,/<div\b[^>]*\bid="cmd-results"[^>]*\brole="listbox"/);
 assert.equal(input.focused,true,'opening focuses the search field');
 const down=dispatch('ArrowDown');
 assert.equal(down.prevented,true);
 assert.equal(api.getActive(),1);
 assert.equal(input.attributes['aria-activedescendant'],'cmd-option-1');
 dispatch('ArrowUp');
 assert.equal(api.getActive(),0);
 assert.equal(input.attributes['aria-activedescendant'],'cmd-option-0');
 const enter=dispatch('Enter');
 assert.equal(enter.prevented,true);
 assert.equal(clicks.length,1,'Enter invokes the active result');
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(clicks[0].act,'nav');
 assert.equal(clicks[0].target.dataset.view,'home');
 assert.equal(dialog.closed,0,'navigation keeps the palette handler contract unchanged');
 api.setQuery('no-command-matches-this-query');
 api.renderCommandResults();
 assert.equal(host.innerHTML.includes('cmd-option-'),false,'an empty result has no option');
 assert.match(host.innerHTML,/role="presentation"/,'the empty state is presentational inside the listbox');
 assert.equal(Object.hasOwn(input.attributes,'aria-activedescendant'),false,'empty results remove the active descendant');
 const escape=dispatch('Escape');
 assert.equal(escape.prevented,true);
 assert.equal(dialog.closed,1,'Escape closes the palette');
});

async function approveSelectedHarness(){
 const appJs=readFileSync(new URL('../app/app.js',import.meta.url),'utf8');
 const writeStart=appJs.indexOf('async function write(');
 const writeEnd=appJs.indexOf('const mobileNavigation=',writeStart);
 const start=appJs.indexOf("if(act==='approve-selected'){");
 const end=appJs.indexOf("if(act==='duplicates')",start);
 assert.ok(writeStart>=0&&writeEnd>writeStart&&start>writeEnd&&end>start,'write and approve-selected blocks are source-checkable');
 const S={questions:[
  {id:'Q1',version:1,review_status:'DRAFT'},
  {id:'Q2',version:3,review_status:'DRAFT'}
 ],settings:{examiner:'GV'},audit:[]};
 const selected=new Set(['Q1','Q2']);
 const renders=[],toasts=[];
 const C=await import('../app/core.js');
 const {tr}=await import('../app/i18n.js');
 const api=new Function('S','selected','render','refresh','toast','C','V','tr',`let busy=false;
let transact=async fn=>fn(S);
${appJs.slice(writeStart,writeEnd)}
async function action(act,el){
${appJs.slice(start,end)}
}
return {run(){return action('approve-selected',{});},setBusy(value){busy=value;},setTransact(fn){transact=fn;}};`)(
  S,selected,()=>renders.push(true),async()=>{},(message,error)=>toasts.push({message,error}),C,{saved:''},tr
 );
 return {api,S,selected,renders,toasts};
}

test('approve-selected preserves questions and selection when the write fails',async()=>{
 const {api,S,selected,renders,toasts}=await approveSelectedHarness();
 api.setTransact(async()=>{throw Error('disk busy');});
 await api.run();
 assert.deepEqual(S.questions.map(q=>[q.id,q.version,q.review_status]),[['Q1',1,'DRAFT'],['Q2',3,'DRAFT']],'a failed write cannot report questions as approved');
 assert.deepEqual([...selected],['Q1','Q2'],'selection remains available for retry');
 assert.equal(renders.length,0,'the success path does not render');
 assert.deepEqual(toasts,[{message:'disk busy',error:true}],'only the write error is shown');
});

test('approve-selected does not mutate or clear selection while a write is busy',async()=>{
 const {api,S,selected,renders,toasts}=await approveSelectedHarness();
 let transactions=0;
 api.setTransact(async fn=>{transactions++;return fn(S);});
 api.setBusy(true);
 await api.run();
 assert.equal(transactions,0,'a busy workspace does not start a transaction');
 assert.deepEqual(S.questions.map(q=>[q.id,q.version,q.review_status]),[['Q1',1,'DRAFT'],['Q2',3,'DRAFT']]);
 assert.deepEqual([...selected],['Q1','Q2']);
 assert.equal(renders.length,0);
 assert.deepEqual(toasts,[],'a skipped busy write shows no success');
});

test('approve-selected commits approval and clears selection only after a successful write',async()=>{
 const {api,S,selected,renders,toasts}=await approveSelectedHarness();
 await api.run();
 assert.deepEqual(S.questions.map(q=>[q.id,q.version,q.review_status]),[['Q1',2,'APPROVED'],['Q2',4,'APPROVED']]);
 assert.ok(S.questions.every(q=>q.approved_by==='GV'&&q.approved_at),'approval provenance is saved');
 assert.deepEqual(S.audit.map(event=>event.type),['QUESTIONS_APPROVED'],'the existing audit event is retained');
 assert.equal(selected.size,0,'successful approval clears the selection');
 assert.equal(renders.length,1,'success refreshes the visible selection state');
 assert.deepEqual(toasts,[{message:'Đã đánh dấu 2 câu là đã đọc.',error:undefined}]);
});
