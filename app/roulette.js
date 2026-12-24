/* One-screen question roulette — the main Oral Exam experience.
 * Load bank → spin one question → read it → spin again, no grading step in between.
 * Follows docs/SIMPLE_QUESTION_ROULETTE_PLAN.md. The full studio (students, exams,
 * grading, projector) stays untouched at studio.html; both share the same IndexedDB
 * workspace, so data written here is visible there and never destroyed. */
import * as C from './core.js';
import {mode,read,transact,initialize,channel} from './db.js';
import {readXlsxRows} from './xlsx.js';
import {validateVietnamesePayload,installVietnameseBank,updateVietnameseBankContent,
 VIETNAMESE_BANK_SEED_FLAG,VIETNAMESE_BANK_REVISION_FLAG,
 validateStarterPayload,installStarterBank,purgeUntouchedStarterData,STARTER_BANK_FLAG,STARTER_BANK_KIND} from './course-bank.js';
import {COURSE_ID,currentCourse,DEFAULT_COURSE,courseUrl,courseDisplayLabel} from './courses.js';
import {usableQuestions,pickNext,filterQuestions,excerpt,pushHistory,shuffleBag,fmtClock} from './roulette-core.js';
import {speakQuestion,stopSpeech} from './speech.js';

const $=s=>document.querySelector(s);
const h=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const app=$('#app'),dialog=$('#dialog');
const COURSE=currentCourse();
const COURSE_META=courseDisplayLabel(COURSE,mode);
let S=null,currentId='',search='',busy=false,bootError=null,justDrawn=false,timerEnd=0,timerInterval=0;
/* Theme sync — stays in lockstep with Studio & Projector via oral-studio-theme.
 * Boot only resolves this tab's theme; it never writes localStorage, so simply opening
 * Roulette does not pin Studio/Projector to the OS-derived theme. Only an explicit
 * toggle stores the user's choice. */
const THEME_KEY='oral-studio-theme';
function storedTheme(){try{const v=localStorage.getItem(THEME_KEY);return v==='dark'||v==='light'?v:'';}catch{return '';}}
function getTheme(){const saved=storedTheme();if(saved)return saved;return window.matchMedia?.('(prefers-color-scheme: dark)').matches?'dark':'light';}
function applyTheme(t,persist=false){const next=t==='dark'?'dark':'light';document.documentElement.dataset.theme=next;if(persist)try{localStorage.setItem(THEME_KEY,next);}catch{}}
function toggleTheme(){applyTheme(getTheme()==='dark'?'light':'dark',true);if(S&&!busy)render();}
applyTheme(getTheme(),false);
const themeQuery=window.matchMedia?.('(prefers-color-scheme: dark)');
if(themeQuery?.addEventListener){themeQuery.addEventListener('change',()=>{if(!storedTheme()){applyTheme(getTheme(),false);if(S&&!busy)render();}});}
window.addEventListener('storage',e=>{if(e.key===THEME_KEY&&(e.newValue==='dark'||e.newValue==='light')){document.documentElement.dataset.theme=e.newValue;if(S&&!busy)render();}});

/* ---------- shared chrome ---------- */
function toast(msg,error=false){
 if(error){const el=$('#error-toast'),text=document.createElement('span'),dismiss=document.createElement('button');
  text.id='error-message';text.textContent=msg;dismiss.type='button';dismiss.dataset.act='dismiss-error';dismiss.textContent='Đóng thông báo';
  el.replaceChildren(text,dismiss);el.classList.add('is-open');return;}
 const el=$('#toast');el.textContent=msg;el.classList.add('is-open');clearTimeout(toast.t);toast.t=setTimeout(()=>el.classList.remove('is-open'),3500);
}
function download(name,content,type='application/json'){const url=URL.createObjectURL(new Blob([content],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),15000);}
function modal(title,body,buttons=[]){
 dialog.returnFocus=document.activeElement;
 dialog.innerHTML=`<div class="modalhead"><h2 id="dialog-title">${title}</h2><button type="button" data-act="close" aria-label="Đóng hộp thoại">&times;</button></div><div class="modalbody">${body}<div id="dialog-error" class="error-toast" role="alert"></div></div><div class="modalfoot">${buttons.join('')}<button type="button" data-act="close">Đóng</button></div>`;
 dialog.showModal();
}
function pickFile(accept,fn){const i=document.createElement('input');i.type='file';i.accept=accept;i.hidden=true;i.onchange=async()=>{i.remove();if(!i.files?.length)return;try{await fn(i.files[0]);}catch(e){toast(e.message,true);}};i.addEventListener('cancel',()=>i.remove());document.body.append(i);i.click();}
async function spreadsheetRows(file){return readXlsxRows(new Uint8Array(await file.arrayBuffer()));}

/* ---------- question rendering (reuses the shipped v12 source styles) ---------- */
const inlineCode=s=>h(s).replace(/`([^`]+)`/g,(_,m)=>`<code>${m}</code>`); // m is already escaped — a second h() would print &lt; as text
function tableHTML(t){return `<div class="tablewrap"><table><thead><tr>${(t.headers||[]).map(x=>`<th scope="col">${h(x)}</th>`).join('')}</tr></thead><tbody>${(t.rows||[]).map(r=>`<tr>${r.map(v=>v===null?'<code class="sql-null">NULL</code>':h(v)).join('')}</tr>`).join('')}</tbody></table></div>`;}
function questionHTML(q,fresh=false){
 const lesson=q.integrated?`TÍCH HỢP · BÀI ${(q.lecture_ids||[]).join(', ')}`:`BÀI ${pad((q.lecture_ids||[1])[0])}`;
 const gLabel=q.question_group==='A'||q.question_group==='B'?`<span>NHÓM ${h(q.question_group)}</span>`:'';
 const meta=`<header class="v12-source-meta"><span>${h(lesson)}</span>${gLabel}<span>${h(q.difficulty_label||q.difficulty_band||'')}</span>${q.question_form?`<span>${h(q.question_form)}</span>`:''}<span>${h(q.id)}</span></header>`;
 const prompt=q.prompt_vi||q.task_vi||q.prompt_en||q.task_en||'(Câu hỏi chưa có nội dung.)';
 const answerHint=q.response_instructions_vi||q.response_instructions;
 const focus=`<div class="v12-source-focus"><span>CÂU HỎI</span><h2 lang="vi" tabindex="-1">${inlineCode(prompt)}</h2><small>${h(q.topic_vi||q.topic||'')}</small>${answerHint?`<div class="v12-source-answer-hint"><span>CÁCH TRẢ LỜI</span><p>${h(answerHint)}</p></div>`:''}</div>`;
 const context=q.context_vi||q.context?`<section class="v12-source-fact"><h3>Tình huống</h3><p>${h(q.context_vi||q.context)}</p></section>`:'';
 const facts=(q.tables||[]).map(t=>t.kind==='schema'
  ?`<section class="v12-source-fact v12-source-schema"><h3>${h(t.caption_vi||`Lược đồ ${t.name}`)}</h3><span class="v12-source-fact-label">CÁC CỘT</span><div class="v12-source-columns">${(t.headers||[]).map(c=>`<code>${h(c)}</code>`).join('')}</div>${t.note_vi?`<p class="v12-source-note">${h(t.note_vi)}</p>`:''}<p class="v12-source-empty">Lược đồ không kèm dòng dữ liệu mẫu.</p></section>`
  :`<section class="v12-source-fact"><h3>${h(t.caption_vi||t.name||'Bảng dữ kiện')}</h3>${tableHTML(t)}</section>`).join('');
 const sql=q.optional_sql?`<section class="v12-source-fact v12-source-sql"><h3>${q.question_form==='Tìm và sửa lỗi SQL'?'SQL cần sửa':'Câu lệnh SQL'}</h3><pre class="sql">${h(q.optional_sql)}</pre></section>`:'';
 const glossary=q.glossary?.length?`<details class="v12-source-glossary"><summary>Chú giải · ${q.glossary.length} mục</summary><div class="v4-glossary-grid">${q.glossary.map(g=>`<div class="v4-term"><code>${h(g.field)}</code><span lang="vi">${h(g.vi)}</span></div>`).join('')}</div></details>`:'';
 const support=(context||facts||sql||glossary)?`<section class="v12-source-support"><h3>Dữ kiện hỗ trợ</h3>${context}${facts?`<div class="v12-source-tables">${facts}</div>`:''}${sql}${glossary}</section>`:'';
 return `<article class="v12-source-question${fresh?' m-reveal':''}${support?' has-support':''}">${meta}${focus}${support}</article>`;
}
/* Instructor-only answer panel. Rendered solely in the roulette instructor screen,
 * hidden automatically in cinema mode (body.rq-cinema), and never included in the
 * projector DTO sent to projector.html. */
function instructorAnswerHTML(q){
 const answers=C.questionAnswers(q);
 const followVi=String(q.optional_follow_up_vi||'').trim();
 const followEn=String(q.optional_follow_up||'').trim();
 const followDup=followVi&&followEn&&followVi===followEn;
 const mistakes=Array.isArray(q.common_misconceptions)?q.common_misconceptions.map(x=>String(x??'').trim()).filter(Boolean):[];
 if(!answers.length&&!followVi&&!followEn&&!mistakes.length)return '';
 const body=answers.length===1
  ?`<p class="rq-answer-text">${answers[0].vi?`<span lang="vi">${inlineCode(answers[0].vi)}</span>`:''}${answers[0].en?`${answers[0].vi?'<br>':''}<span class="rq-answer-en" lang="en">${inlineCode(answers[0].en)}</span>`:''}</p>`
  :answers.length>1
   ?`<ul class="rq-answer-list">${answers.map(a=>`<li>${a.vi?`<span lang="vi">${inlineCode(a.vi)}</span>`:''}${a.en?`${a.vi?'<br>':''}<span class="rq-answer-en" lang="en">${inlineCode(a.en)}</span>`:''}</li>`).join('')}</ul>`
   :'';
 const follow=(followVi||followEn)?`<p class="rq-answer-follow"><b>Gợi mở:</b> ${followVi?`<span lang="vi">${h(followVi)}</span>`:''}${followEn&&!followDup?`${followVi?' · ':''}<span lang="en">${h(followEn)}</span>`:''}</p>`:'';
 const warn=mistakes.length?`<p class="rq-answer-note"><b>Ngộ nhận thường gặp:</b> ${mistakes.map(h).join('; ')}</p>`:'';
 return `<details class="rq-answer-panel m-panel m-desk" open><summary><span class="rq-answer-title">Đáp án kỳ vọng</span><span class="v12-answer-badge">Chỉ giảng viên · Không hiện trên màn chiếu</span><span class="m-hanko" aria-hidden="true">GV</span></summary><div class="rq-answer-body">${body}${follow}${warn}</div></details>`;
}

/* ---------- optional draw sounds ----------
 * Shares the 'hsb-draw-sound-optin' localStorage key with the exam-day theatre so the
 * preference is app-wide. Default on (matching the theatre); never a dependency. */
let audioCtx=null;
const soundKey='hsb-draw-sound-optin';
const soundEnabled=()=>{try{return localStorage.getItem(soundKey)!=='no';}catch{return true;}};
const rememberSound=v=>{try{localStorage.setItem(soundKey,v?'yes':'no');}catch{}};
function tone(freq,at,dur,type,gain,glide){
 const osc=audioCtx.createOscillator(),g=audioCtx.createGain();
 osc.type=type;osc.frequency.setValueAtTime(freq,at);
 if(glide)osc.frequency.exponentialRampToValueAtTime(glide,at+dur);
 g.gain.setValueAtTime(.0001,at);g.gain.exponentialRampToValueAtTime(gain,at+.012);g.gain.exponentialRampToValueAtTime(.0001,at+dur);
 osc.connect(g);g.connect(audioCtx.destination);osc.start(at);osc.stop(at+dur+.03);
}
function drawSound(type){
 if(!soundEnabled())return;
 try{
  if(!audioCtx)audioCtx=new (window.AudioContext||window.webkitAudioContext)();
  if(audioCtx.state==='suspended')audioCtx.resume().catch(()=>{});
  const now=audioCtx.currentTime;
  if(type==='tick')tone(330+Math.random()*170,now,.05,'triangle',.03);
  else if(type==='land'){tone(215,now,.09,'triangle',.06,150);tone(660,now,.11,'sine',.035,430);}
  else if(type==='win'){[523.25,659.25,783.99].forEach((f,i)=>tone(f,now+i*.085,.26,'sine',.06));tone(1567.98,now+.28,.32,'sine',.04);}
 }catch{/* sound is an optional enhancement */}
}

/* ---------- compact in-hero reels ----------
 * The question is committed to the database BEFORE the reels move, so the animation
 * never decides the result (the same contract as the exam-day theatre). Short by
 * design, skippable by click or Escape, instant under prefers-reduced-motion. */
const CELLS=5,CENTER=2;
const SEQ=['01','02','03','04','05','06','07','08','09','10','A','B'];
const DUR=[620,800,980],BRAKE=160,SPEED=[9,12,15];
const easeOut=x=>1-Math.pow(1-x,3);
function reelValuesFor(q){
 return [pad((q.lecture_ids||[1])[0]),
  String(q.difficulty_label||q.difficulty_band||'—').split(' ')[0].slice(0,8).toUpperCase(),
  q.id.split('-').slice(-2).join('-')];
}
/* Manga corner index (01/02/03) for every reel: decorative, never read aloud. */
function reelIndexTag(i){return `<span class="m-tag m-omikuji-idx" aria-hidden="true">${pad(i+1)}</span>`;}
function landedReels(values){
 const labels=['BÀI','MỨC ĐỘ','MÃ'];
 // The resting offset lives in the stylesheet: CSP style-src 'self' drops inline style
 // attributes in markup, so the landed position must not be written as an attribute here.
 const settled=values.every(v=>v!=='—');
 const wrap=open=>open+labels.map((l,i)=>`
  <div class="rq-reel m-omikuji is-landed">${reelIndexTag(i)}<span class="rq-reel-label">${l}</span><div class="rq-reel-window is-landed"><div class="rq-reel-strip">${Array.from({length:CELLS},(_,k)=>`<span class="rq-reel-cell${k===CENTER?' is-target':''}">${k===CENTER?h(values[i]):h(SEQ[(k*5+i)%SEQ.length])}</span>`).join('')}</div></div></div>`).join('');
 return settled
  ?`<div class="rq-reels" role="img" aria-label="Kết quả quay: Bài ${h(values[0])} · Mức độ ${h(values[1])} · Mã ${h(values[2])}">${wrap('')}</div>`
  :`<div class="rq-reels" aria-hidden="true">${wrap('')}</div>`;
}
function rollingReels(){
 return `<div class="rq-reels is-rolling" aria-hidden="true">${['BÀI','MỨC ĐỘ','MÃ'].map((l,i)=>`
  <div class="rq-reel m-omikuji">${reelIndexTag(i)}<span class="rq-reel-label">${l}</span><div class="rq-reel-window"><div class="rq-reel-strip">${Array.from({length:CELLS},()=>`<span class="rq-reel-cell">?</span>`).join('')}</div></div></div>`).join('')}</div>`;
}
/** Spin the three reels and land them on `values`. Resolves when the last reel lands.
 *  Background-tab safety: a hidden page throttles requestAnimationFrame to zero, so a
 *  wall-clock watchdog lands the reels even when no frame fires (same contract as the
 *  exam-day theatre); the committed result never depends on the animation finishing. */
function animateReels(host,values){
 return new Promise(resolve=>{
  const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false;
  const strips=[...host.querySelectorAll('.rq-reel-strip')];
  const windows=[...host.querySelectorAll('.rq-reel-window')];
  const heights=windows.map(w=>w.getBoundingClientRect().height||44);
  let settled=false;
  const done=()=>{if(!settled){settled=true;resolve();}};
  const paint=(i,p)=>{
   const strip=strips[i],H=heights[i],cells=[...strip.children];
   const fl=Math.floor(p),f=p-fl;
   strip.style.transform=`translateY(${(f-CENTER)*H}px)`;
   for(let k=0;k<CELLS;k++)cells[k].textContent=SEQ[((fl+CENTER-k)%SEQ.length+SEQ.length)%SEQ.length];
  };
  const land=i=>{
   const strip=strips[i];if(!strip||strip.dataset.landed)return;strip.dataset.landed='1';
   const H=heights[i],cells=[...strip.children];
   strip.style.transition='none';strip.style.transform=`translateY(${-CENTER*H}px)`;
   cells[CENTER].textContent=values[i];cells[CENTER].classList.add('is-target');
   for(let k=0;k<CELLS;k++)if(k!==CENTER)cells[k].textContent=SEQ[(i*3+k)%SEQ.length];
   windows[i].classList.add('is-landed');
   drawSound(i===2?'win':'land');
   if(i===2)done();
  };
  if(reduced||!strips.length){[0,1,2].forEach(land);return;}
  let skipped=false,raf=0,watchdog=0,lastTick=0;
  // Skip means land NOW, outside the animation loop: a throttled page may never paint
  // another frame, so the promised instant result must not wait for one.
  const setSkipped=()=>{if(settled)return;skipped=true;[0,1,2].forEach(land);stop();done();};
  const onSkip=()=>setSkipped();
  const onKey=e=>{if(e.key==='Escape'){e.preventDefault();setSkipped();}};
  const onVisible=()=>{if(document.visibilityState==='visible')setSkipped();};
  window.addEventListener('keydown',onKey);
  document.addEventListener('visibilitychange',onVisible);
  host.addEventListener('click',onSkip,{once:true});
  const stop=()=>{cancelAnimationFrame(raf);clearTimeout(watchdog);window.removeEventListener('keydown',onKey);document.removeEventListener('visibilitychange',onVisible);};
  const state=[0,1,2].map(i=>({p:Math.floor(Math.random()*SEQ.length),t0:0}));
  const frame=ts=>{
   let alive=false;
   state.forEach((st,i)=>{
    const strip=strips[i];if(!strip||strip.dataset.landed)return;
    if(!st.t0)st.t0=ts;
    if(skipped){land(i);return;}
    const t=ts-st.t0,D=DUR[i];
    if(t<D){st.p+=SPEED[i]*Math.min(64,ts-(st.last||ts))/1000;st.last=ts;paint(i,st.p);
     if(ts-lastTick>90){drawSound('tick');lastTick=ts;}
     alive=true;}
    else{
     const x=Math.min(1,(t-D)/BRAKE),target=Math.ceil(st.p);
     paint(i,st.p+(target-st.p)*easeOut(x));
     if(x>=1)land(i);else alive=true;
    }
   });
   if(alive)raf=requestAnimationFrame(frame);else{stop();[0,1,2].forEach(land);}
  };
  watchdog=setTimeout(()=>{skipped=true;[0,1,2].forEach(land);stop();done();},Math.max(...DUR)+BRAKE+600);
  raf=requestAnimationFrame(frame);
 });
}

/* ---------- data access ---------- */
async function refresh(){
 S=await read();
 if(!S)return;
 const usable=new Set(usableQuestions(S).map(q=>q.id));
 if(!usable.has(currentId))currentId=S.settings?.roulette_last&&usable.has(S.settings.roulette_last)?S.settings.roulette_last:'';
}
function currentQuestion(){return S?.questions.find(q=>q.id===currentId)||null;}
const projSync=typeof BroadcastChannel!=='undefined'?new BroadcastChannel('oral-exam-projector-sync'):null;
const PROJ_STATE_KEY='oral-exam-projector-state';
function syncToProjector(){
 const q=currentQuestion();
 if(!q)return;
 const dto={
  type:'question',slot:1,total_slots:1,question_id:q.id,lecture_ids:q.lecture_ids||[1],
  source_bank:q.source_bank||'',question_group:q.question_group||'',difficulty_label:q.difficulty_label||q.difficulty_band||'',
  question_form:q.question_form||'',topic_vi:q.topic_vi||q.topic||'',integrated:!!q.integrated,
  title_en:q.title_en||'',title_vi:q.title_vi||'',case_intro_en:q.case_intro_en||'',case_intro_vi:q.case_intro_vi||'',
  task_en:q.task_en||'',task_vi:q.task_vi||'',tables:q.tables||[],glossary:q.glossary||[],
  prompt:q.prompt_vi||q.prompt_en||'',prompt_en:q.prompt_en||'',prompt_vi:q.prompt_vi||'',
  context:q.context||'',context_vi:q.context_vi||'',instructions:q.response_instructions||'',
  instructions_vi:q.response_instructions_vi||'',table:q.table||null,sql:q.optional_sql||'',
  diagram:q.diagram||null,time:{remaining:timerEnd?timerLeft():120,end_at:timerEnd||null},paused:false,
  student_name:'Quay câu hỏi nhanh',student_id:'',attempt_no:1
 };
 projSync?.postMessage(dto);
 try{localStorage.setItem(PROJ_STATE_KEY,JSON.stringify(dto));}catch{}
}
if(projSync)projSync.onmessage=e=>{if(e.data?.type==='ready')syncToProjector();};

/* ---------- spin ---------- */
async function spin(){
 if(busy)return;
 const hero=$('.rq-hero');if(!hero)return;
 busy=true;
 stopSpeech(); // a new draw silences the previous question's read
 const rollButton=hero.querySelector('[data-act="spin"]');
 if(rollButton)rollButton.disabled=true;
 try{
  let picked=null;
  await transact(s=>{
   const ids=usableQuestions(s).map(q=>q.id);
   if(!ids.length)throw new Error('Ngân hàng chưa có câu hỏi để quay. Hãy nạp câu hỏi trước.');
   const r=pickNext(s.settings?.roulette_bag,ids);
   picked=r.id;
   if(!s.settings)s.settings={};
   s.settings.roulette_bag=r.bag;
   s.settings.roulette_last=picked;
   s.settings.roulette_history=pushHistory(s.settings.roulette_history,picked,C.now());
   C.event(s,'QUESTION_DRAWN',{id:picked,cycle_remaining:r.bag.length,usable:ids.length});
  });
  S=await read();
  const q=S.questions.find(x=>x.id===picked);
  C.assert(q,'Câu vừa quay không còn trong ngân hàng.');
  currentId=picked;
  justDrawn=true;
  // Broadcast a question-free rolling cue so an open projector tab lights up & spins in sync.
  const rollCue={
   type:'rolling',phase:'spinning',slot:1,total_slots:1,
   lecture_ids:q.lecture_ids||[1],topic_vi:q.topic_vi||q.topic||'',
   question_id:q.id,values:reelValuesFor(q),
   student_name:'Quay câu hỏi nhanh',student_id:'',preview:false
  };
  projSync?.postMessage(rollCue);
  try{localStorage.setItem(PROJ_STATE_KEY,JSON.stringify(rollCue));}catch{}
  // In-place reveal: reels roll inside the hero, the result never turns into a modal.
  const cardHost=hero.querySelector('.rq-card');
  const reelsHost=hero.querySelector('.rq-reel-host');
  hero.classList.add('is-rolling');
  if(cardHost)cardHost.hidden=true;
  if(reelsHost)reelsHost.innerHTML=rollingReels();
  await animateReels(reelsHost,reelValuesFor(q));
 }catch(error){toast(error.message,true);}
 finally{
  busy=false;
  render();
  const heading=$('.v12-source-focus h2');
  if(heading)heading.focus({preventScroll:true});
 }
}

/* ---------- answer timer: a pacing aid, kept in memory only ----------
 * One click starts a 2-minute countdown that floats above every mode (including
 * cinema, where the presenter needs it); clicking again stops it. It never touches
 * the database and never auto-penalises anything. */
const TIMER_SECONDS=120;
function timerLeft(){return Math.max(0,Math.ceil((timerEnd-Date.now())/1000));}
function stopTimer(){timerEnd=0;clearInterval(timerInterval);timerInterval=0;const el=$('.rq-timer-float');if(el)el.remove();else render();}
function tickTimer(){
 const el=$('.rq-timer-float');
 if(!el){if(timerEnd)render();return;}
 const left=timerLeft();
 if(left<=0){stopTimer();toast('Hết 2 phút — câu trả lời vẫn tiếp tục.');return;}
 el.querySelector('b').textContent=fmtClock(left);
 el.classList.toggle('is-last-10',left<=10);
}
function startTimer(){
 timerEnd=Date.now()+TIMER_SECONDS*1000;
 if(!timerInterval)timerInterval=setInterval(tickTimer,500);
 render();tickTimer();
}

/* ---------- page ---------- */
function render(){
 if(!S)return;
 const usable=usableQuestions(S);
 // An uninitialized bag means "no question has been shown yet" — show the full cycle,
 // not an exhausted one. Only an explicit empty array after a full pass is exhausted.
 const savedBag=S.settings?.roulette_bag;
 const bag=Array.isArray(savedBag)?savedBag.filter(id=>usable.some(x=>x.id===id)):usable.map(x=>x.id);
 const q=currentQuestion();
 const values=q?reelValuesFor(q):['—','—','—'];
 const results=search?filterQuestions(usable,search):usable;
 const shown=results.slice(0,80);
 const qById=new Map(usable.map(u=>[u.id,u]));
 const history=(S.settings?.roulette_history||[]).filter(x=>qById.has(x.id)&&x.id!==currentId);
 const historyChips=history.length?`<div class="rq-history m-history" aria-label="Các câu vừa quay trước đó"><span class="rq-history-label">VỪA QUAY:</span>${history.slice(0,6).map(x=>`<button type="button" class="rq-history-chip" data-act="view" data-id="${h(x.id)}" title="${h(excerpt(qById.get(x.id),90))}">${h(x.id.split('-').slice(-2).join('-'))}</button>`).join('')}</div>`:'';
 const bagEmpty=usable.length>0&&!bag.length;
 app.innerHTML=`<div class="rq-page">
  <header class="rq-topbar">
   <div class="rq-brand"><img src="icon.svg" width="30" height="30" alt=""><div><strong>Oral Exam</strong><span>${h(COURSE_META.label)} · quay câu hỏi vấn đáp</span></div><span class="m-hanko m-hanko-brand" aria-hidden="true">OE</span></div>
   <div class="rq-top-actions">
    ${mode==='demo'?'<span class="rq-chip rq-chip-demo">Dùng thử</span>':''}
    <button type="button" class="rq-btn rq-btn-ghost rq-theme-toggle" data-act="theme" aria-pressed="${getTheme()==='dark'}" aria-label="${getTheme()==='dark'?'Chuyển sang giao diện sáng':'Chuyển sang giao diện tối'}" title="${getTheme()==='dark'?'Chuyển sang giao diện sáng':'Chuyển sang giao diện tối'}">${getTheme()==='dark'?'☀ Tối':'☾ Sáng'}</button>
    <button type="button" class="rq-btn rq-btn-ghost" data-act="sound" aria-pressed="${soundEnabled()}">${soundEnabled()?'Âm thanh: Bật':'Âm thanh: Tắt'}</button>
    <button type="button" class="rq-btn rq-btn-ghost" data-act="import-bank" title="Nạp file câu hỏi (JSON, CSV hoặc Excel)" aria-label="Nạp file câu hỏi">Nạp file</button>
    <button type="button" class="rq-btn rq-btn-ghost" data-act="download-bank" title="Xuất ngân hàng câu hỏi ra file" aria-label="Xuất ngân hàng câu hỏi">Xuất ngân hàng</button>
    <button type="button" class="rq-btn ${mode==='demo'?'rq-btn-demo is-active':'rq-btn-ghost'}" data-act="toggle-demo" title="${mode==='demo'?'Quay lại ngân hàng dữ liệu thật':'Chuyển sang không gian dùng thử tách biệt'}">${mode==='demo'?'Thoát dùng thử':'Dùng thử'}</button>
    <button type="button" class="rq-btn rq-btn-ghost" data-act="open-projector" title="Mở màn chiếu cho sinh viên">Mở màn chiếu ↗</button>
    <button type="button" class="rq-btn rq-btn-ghost" data-act="goto-studio" title="Ngân hàng, lớp, đợt thi, chấm điểm, màn chiếu">Mở Studio →</button>
   </div>
  </header>
  <main id="content" class="rq-main" tabindex="-1">
   <section class="rq-hero m-panel${q?' has-question':''}" aria-label="Câu hỏi đang xem">
    <div class="m-speedlines" aria-hidden="true"></div>
    ${q?`<div class="m-hanko m-hanko-ok" aria-hidden="true">OK</div>`:''}
    ${q&&justDrawn?`<div class="m-seal" aria-hidden="true">ĐÃ RÚT</div>`:''}
    <div class="rq-reel-host">${landedReels(values)}</div>
    <div class="rq-card${justDrawn?' is-just-drawn':''}">${q?`<div class="rq-live" aria-live="polite" aria-atomic="true">${questionHTML(q,justDrawn)}</div>${instructorAnswerHTML(q)}`:`
     <div class="rq-empty">
      <span class="rq-empty-kicker">${usable.length?`${usable.length.toLocaleString('vi-VN')} câu sẵn sàng`:'Chưa có câu hỏi'}</span>
      <h2 class="m-prompt">${usable.length?'Bấm Quay câu để rút một câu':'Nạp câu hỏi để bắt đầu'}</h2>
      <p>${usable.length?'Mỗi lượt một câu — không lặp trong vòng.':'Nạp JSON, CSV hoặc Excel. Hoặc bấm Dùng thử để xem trước.'}</p>
      ${usable.length?'':`${bootError?`<div class="rq-boot-warn">Không nạp được bộ câu hỏi sẵn có: ${h(bootError.message)}</div>`:''}<div class="btnrow"><button type="button" class="rq-btn rq-btn-primary" data-act="import-bank">Nạp câu hỏi</button><button type="button" class="rq-btn rq-btn-ghost" data-act="toggle-demo">Dùng thử</button></div>`}
     </div>`}</div>
    ${q?`<div class="rq-card-actions">
     <button type="button" class="rq-btn rq-btn-ghost" data-act="timer">${timerEnd?'⏱ '+fmtClock(timerLeft())+' · Dừng':'⏱ Hẹn giờ 2 phút'}</button>
     <button type="button" class="rq-btn rq-btn-ghost" data-act="speak">▶ Đọc to</button>
     <button type="button" class="rq-btn rq-btn-ghost" data-act="stop-speech">■ Dừng đọc</button>
     <button type="button" class="rq-btn rq-btn-ghost" data-act="copy">⧉ Sao chép</button>
     <button type="button" class="rq-btn rq-btn-ghost" data-act="cinema">⤢ Toàn màn hình</button>
    </div>`:''}
    <div class="rq-actions">
     <button type="button" class="rq-spin m-cta" data-act="spin" ${usable.length&&!busy?'':'disabled'}>
      <span class="rq-spin-icon" aria-hidden="true">⟳</span><span>${bagEmpty?'Xáo vòng mới':(q?'Quay câu khác':'Quay câu')}</span>
     </button>
     ${usable.length?`<p class="rq-cycle">${bag.length?`Còn <b>${bag.length.toLocaleString('vi-VN')}</b>/${usable.length.toLocaleString('vi-VN')} câu trong vòng · <kbd>Space</kbd>`:'Hết vòng · quay để xáo vòng mới'}</p>`:''}
    </div>
    ${historyChips}
   </section>
   ${usable.length?`
   <section class="rq-library m-panel m-sheet" aria-label="Ngân hàng câu hỏi">
    <div class="rq-library-head">
     <h2>Ngân hàng câu <span class="rq-count">${results.length.toLocaleString('vi-VN')}</span></h2>
     <div class="rq-search">${search?`<button type="button" class="rq-search-clear" data-act="clear-search" aria-label="Xoá tìm kiếm">×</button>`:''}<input id="rq-search" type="search" value="${h(search)}" placeholder="Tìm nội dung hoặc mã câu ( / )" aria-label="Tìm câu hỏi"></div>
    </div>
    <div class="rq-list" role="list">
     ${shown.map(x=>`<div class="rq-row${x.id===currentId?' is-current':''}" role="listitem" data-act="view" data-id="${h(x.id)}" ${x.id===currentId?'aria-current="true"':''} title="Xem câu này">
       <span class="rq-row-id">${h(x.id)}</span>
       <span class="rq-row-meta">${x.integrated?'Tích hợp':`Bài ${pad((x.lecture_ids||[1])[0])}`}${x.question_form||x.difficulty_label?` · ${h(x.question_form||x.difficulty_label)}`:x.question_group==='A'||x.question_group==='B'?` · Nhóm ${h(x.question_group)}`:''}</span>
       <span class="rq-row-text">${h(excerpt(x))}</span>
       <button type="button" class="rq-row-view" data-act="view" data-id="${h(x.id)}" ${x.id===currentId?'disabled':''}>${x.id===currentId?'Đang xem':'Xem'}</button>
      </div>`).join('')||`<p class="rq-list-empty">Không có câu nào khớp “${h(search)}”.</p>`}
     ${results.length>shown.length?`<p class="rq-list-more">Hiển thị 80 / ${results.length.toLocaleString('vi-VN')} kết quả — nhập thêm từ khoá để thu hẹp.</p>`:''}
    </div>
   </section>`:''}
  </main>
  ${timerEnd?`<div class="rq-timer-float m-timer" role="timer" aria-label="Thời gian trả lời còn lại"><b>${fmtClock(timerLeft())}</b><span>còn lại</span></div>`:''}
  <footer class="rq-foot">
   <button type="button" class="rq-link" data-act="reset-cycle">Xáo vòng mới</button>
   <span class="rq-sep">·</span>
   <button type="button" class="rq-link" data-act="backup">Sao lưu dữ liệu</button>
   <span class="rq-sep">·</span>
   <a class="rq-link" href="index.html">Studio (lớp · chấm điểm · màn chiếu)</a>
   <span class="rq-sep">·</span>
   <a class="rq-link" href="${mode==='demo'?'./roulette.html':'./roulette.html?demo=1'}">${mode==='demo'?'Chuyển sang dữ liệu thật':'Dùng thử với dữ liệu mẫu'}</a>
   <span class="rq-foot-note">Dữ liệu lưu trên trình duyệt này.</span>
  </footer>
 </div>
 <div class="rq-cinema-bar"><button type="button" class="rq-btn" data-act="exit-cinema">⤡ Thoát toàn màn hình (Esc)</button><span>Space: quay câu khác</span></div>`;
 const searchInput=$('#rq-search');
 if(searchInput){
  searchInput.addEventListener('input',()=>{
   search=searchInput.value;
   if(busy)return; // the spin's render will filter with the latest query
   const sel=searchInput.selectionStart;
   render();
   const again=$('#rq-search');if(again){again.focus();try{again.setSelectionRange(sel,sel);}catch{}}
  });
  if(search)searchInput.focus();
 }
 justDrawn=false;
 syncToProjector();
}

/* ---------- actions ---------- */
/* The parsers assert in English; the few messages a wrong file can produce are mapped so
 * the instructor sees what to fix without reading the code. */
const IMPORT_ERROR_VI={
 'Question header not found':'Không tìm thấy dòng tiêu đề câu hỏi (chấp nhận: Câu hỏi, Nội dung, prompt_vi, prompt_en, id, ID).',
 'JSON must contain a questions array':'File JSON cần có mảng "questions".',
 'Import contains no questions':'File không chứa câu hỏi nào.',
 'Bảng câu hỏi trống':'File không có dòng dữ liệu nào.'
};
const importErrorVi=e=>IMPORT_ERROR_VI[String(e?.message||e)]||String(e?.message||e);
async function action(act,el){
 if(act==='theme'){toggleTheme();return;}
 if(act==='sound'){rememberSound(!soundEnabled());if(!busy)render();return;}
 if(act==='open-projector'){syncToProjector();window.open('./projector.html','_blank','noopener');return;}
 if(act==='goto-studio'){stopSpeech();location.assign('./index.html'+(mode==='demo'?'?demo=1':''));return;}
 if(act==='toggle-demo'){stopSpeech();location.assign(courseUrl(COURSE_ID,{demo:mode!=='demo'}));return;}
 // A render mid-spin would detach the animating reels; defer page-changing actions
 // until the spin settles (the spin's own render picks up the current state).
 if(busy&&['view','clear-search'].includes(act))return;
 if(act==='dismiss-error'){el.closest('.error-toast').classList.remove('is-open');return;}
 if(act==='close'){dialog.close();return;}
 if(act==='spin'){await spin();return;}
 if(act==='view'){
  stopSpeech();
  const id=el.dataset.id;
  if(id!==currentId){
   currentId=id;
   await transact(s=>{if(!s.settings)s.settings={};s.settings.roulette_last=id;});
  }
  await refresh();render();
  $('.rq-hero')?.scrollIntoView({behavior:'smooth',block:'start'});
  $('.v12-source-focus h2')?.focus({preventScroll:true});
  return;
 }
 if(act==='clear-search'){search='';render();$('#rq-search')?.focus();return;}
 if(act==='timer'){timerEnd?stopTimer():startTimer();return;}
 if(act==='reset-cycle'){
  let count=0;
  await transact(s=>{
   const ids=usableQuestions(s).map(q=>q.id);
   if(!s.settings)s.settings={};
   s.settings.roulette_bag=shuffleBag(ids);
   count=ids.length;
  });
  await refresh();render();
  toast(`Đã xáo vòng mới: ${count.toLocaleString('vi-VN')} câu, chưa câu nào được hiện.`);
  return;
 }
 if(act==='speak'){
  const q=currentQuestion();C.assert(q,'Chưa có câu hỏi nào được hiển thị.');
  const text=(q.prompt_vi||q.task_vi||q.prompt_en||q.task_en||'').trim();
  C.assert(text,'Câu hỏi này chưa có nội dung để đọc.');
  const lang=/[ăâđêôơưáàảãạắằẳẵặấầẩẫậéèẻẽẹếềểễệíìỉĩịóòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵ]/i.test(text)?'vi':'en';
  const engine=await speakQuestion(text,lang);
  if(engine==='browser')toast('Đang đọc bằng giọng trình duyệt.');
  else if(engine!=='cancelled')toast('Đang đọc câu hỏi…');
  return;
 }
 if(act==='stop-speech'){stopSpeech();toast('Đã dừng đọc.');return;}
 if(act==='copy'){
  const q=currentQuestion();C.assert(q,'Chưa có câu hỏi nào được hiển thị.');
  const parts=[q.prompt_vi||q.task_vi||q.prompt_en||q.task_en||''];
  if(q.context_vi||q.context)parts.unshift('Tình huống: '+(q.context_vi||q.context));
  if(q.optional_sql)parts.push('SQL: '+q.optional_sql);
  const text=`[${q.id}] `+parts.filter(Boolean).join('\n\n');
  try{
   await navigator.clipboard.writeText(text);
  }catch{
   // Occluded or permission-restricted pages reject the async clipboard; the legacy
   // command path still works for a same-tick user gesture.
   const ta=document.createElement('textarea');ta.value=text;
   ta.style.position='fixed';ta.style.opacity='0';
   document.body.append(ta);ta.select();
   const ok=document.execCommand('copy');ta.remove();
   C.assert(ok,'Không sao chép nội dung. Hãy bấm lại sau khi chuyển sang trang này.');
  }
  toast('Đã sao chép nội dung câu hỏi.');
  return;
 }
 if(act==='cinema'){
  document.body.classList.add('rq-cinema');
  window.scrollTo({top:0,behavior:'smooth'});
  try{await document.documentElement.requestFullscreen();}catch{/* cinema also works without fullscreen */}
  return;
 }
 if(act==='exit-cinema'){
  document.body.classList.remove('rq-cinema');
  if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
  return;
 }
 if(act==='import-bank'){importBank();return;}
 if(act==='confirm-import-bank'){
  const fresh=dialog.importQuestions||[];
  let added=0;
  const addedIds=[];
  await transact(s=>{
   for(const raw of fresh){
    if(C.validateQuestion(raw,false).length)continue;
    if(s.questions.some(q=>q.id===raw.id))continue;
    s.questions.push({...raw,version:Number(raw.version)||1,updated_at:C.now(),review_status:'APPROVED',approved_by:s.settings?.examiner||'Giảng viên',approved_at:C.now()});
    added++;addedIds.push(raw.id);
   }
   if(added&&s.settings){
    // Newly loaded questions belong in the running cycle, not after it.
    s.settings.roulette_bag=[...(s.settings.roulette_bag||[]),...addedIds];
   }
   C.event(s,'BANK_IMPORTED',{filename:dialog.importFile,created:added});
  });
  dialog.close();await refresh();render();
  toast(added?`Đã nạp ${added} câu mới vào ngân hàng.`:'Không có câu mới nào được nạp (mã đã tồn tại hoặc dữ liệu lỗi).',!added);
  return;
 }
 if(act==='download-bank'){
  const bank=S.questions.filter(q=>q.review_status!=='ARCHIVED');
  C.assert(bank.length,'Ngân hàng đang trống.');
  download(`${COURSE_ID}_QuestionBank_${new Date().toISOString().slice(0,10)}.json`,
   JSON.stringify({schema_version:C.SCHEMA_VERSION,kind:'QUESTION_BANK_EXPORT',course_id:COURSE_ID,exported_at:C.now(),questions:bank},null,2));
  toast(`Đã tải ${bank.length} câu (không kèm điểm hay dữ liệu lượt thi).`);
  return;
 }
 if(act==='backup'){
  await transact(s=>{s.settings.last_backup_export=C.now();C.event(s,'BACKUP_EXPORTED',{mode});});
  await refresh();
  download(`${COURSE_ID}_Backup_${mode}_${new Date().toISOString().replace(/[:.]/g,'-')}.json`,
   JSON.stringify({kind:'HSB3102E_ORAL_BACKUP',schema_version:C.SCHEMA_VERSION,mode,exported_at:C.now(),state:S},null,2));
  toast('Đã tạo file backup. Hãy kiểm tra thư mục tải xuống.');
  return;
 }
}
function importBank(){
 pickFile('.json,.csv,.xlsx',async file=>{
  let parsed;
  try{parsed=/\.xlsx$/i.test(file.name)?C.parseBankRows(await spreadsheetRows(file),file.name):C.parseBank(await file.text(),file.name);}
  catch(e){toast(`Không đọc được file “${h(file.name)}”: ${importErrorVi(e)}`,true);return;}
  const existing=new Set(S.questions.map(q=>q.id));
  const fresh=parsed.questions.filter(q=>!existing.has(q.id));
  const valid=fresh.filter(q=>C.validateQuestion(q,false).length===0);
  const invalid=fresh.length-valid.length;
  const withAnswer=parsed.questions.filter(q=>C.questionAnswers(q).length>0).length;
  const body=`<p><b>${parsed.questions.length}</b> câu trong file (<b>${withAnswer}</b> câu có đáp án) · <b>${valid.length}</b> câu mới sẽ nạp · <b>${parsed.questions.length-valid.length}</b> bỏ qua (mã đã có hoặc lỗi cấu trúc)</p>`
   +`<p class="tiny muted">Mã đã tồn tại không bị ghi đè — ngân hàng cũ giữ nguyên. Đáp án là tùy chọn (có hay không đều nạp được và chỉ hiện cho giảng viên).</p>`
   +(invalid||parsed.errors.length?`<div class="importerrors">${[...parsed.errors.slice(0,8),invalid?`${invalid} câu mới bị bỏ vì thiếu cấu trúc bắt buộc (id, bài học, nhóm, nội dung).`:''].filter(Boolean).map(h).join('<br>')}</div>`:'')
   +`<div class="tablewrap"><table><caption>10 câu đầu sẽ nạp</caption><thead><tr><th>Mã</th><th>Chủ đề</th><th>Nội dung</th><th>Đáp án (GV)</th></tr></thead><tbody>${valid.slice(0,10).map(x=>{const ans=C.questionAnswers(x);const ansText=ans.length?(ans[0].vi||ans[0].en):'';return `<tr><td>${h(x.id)}</td><td>${h(x.topic_vi||x.topic||'—')}</td><td>${h(excerpt(x,90))}</td><td>${ansText?h(ansText.length>72?ansText.slice(0,71)+'…':ansText):'<span class="muted">—</span>'}</td></tr>`;}).join('')}</tbody></table></div>`;
  modal('Xem trước ngân hàng nạp vào',body,[`<button type="button" class="rq-btn rq-btn-primary" data-act="confirm-import-bank" ${valid.length?'':'disabled'}>Nạp ${valid.length} câu mới</button>`]);
  dialog.importQuestions=valid;dialog.importFile=file.name;
 });
}

/* ---------- keyboard: Space = spin, / = search ---------- */
window.addEventListener('keydown',e=>{
 if(dialog.open)return;
 // A focused interactive control owns the keys; the programmatically focused question
 // heading (tabindex="-1") does not, so shortcuts keep working right after a spin.
 const active=document.activeElement;
 if(active&&active!==document.body&&active.getAttribute('tabindex')!=='-1')return;
 if(/^(INPUT|TEXTAREA|SELECT)$/.test(active?.tagName||''))return;
 if(e.code==='Space'){e.preventDefault();spin();}
 else if(e.key==='/'){e.preventDefault();$('#rq-search')?.focus();}
});

/* A #question-id hash opens that question (bookmarks / sharing a specific prompt). */
window.addEventListener('hashchange',async()=>{
 const hashId=decodeURIComponent(location.hash.slice(1)||'');
 if(!hashId||!S?.questions.some(q=>q.id===hashId))return;
 currentId=hashId;
 await refresh();render();
 $('.rq-hero')?.scrollIntoView({behavior:'smooth',block:'start'});
});

/* Leaving fullscreen always leaves cinema mode (Esc exits the browser fullscreen). */
document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement)document.body.classList.remove('rq-cinema');});
dialog.addEventListener('close',()=>{if(dialog.returnFocus?.isConnected)dialog.returnFocus.focus();else $('#content')?.focus();});
if(!('closedBy' in HTMLDialogElement.prototype)){
 let downOnBackdrop=false;
 dialog.addEventListener('pointerdown',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();downOnBackdrop=e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom;}else downOnBackdrop=false;});
 dialog.addEventListener('pointerup',e=>{if(!downOnBackdrop||e.target!==dialog)return;const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();downOnBackdrop=false;});
}
if(!window.CSS?.supports?.('container-type: scroll-state')){
 let lastScrollY=window.scrollY;
 window.addEventListener('scroll',()=>{const y=window.scrollY;document.body.classList.toggle('is-scrolled-down',y>80&&y>lastScrollY);lastScrollY=y;},{passive:true});
}

/* ---------- cross-tab ---------- */
channel.onmessage=async()=>{await refresh();if(!busy)render();};

/* ---------- boot ---------- */
async function seedVietnameseBank(){
 if(COURSE_ID!=='HSB3102E')return;
 const state=await read();
 if(state?.settings?.[VIETNAMESE_BANK_SEED_FLAG]&&Number(state.settings[VIETNAMESE_BANK_REVISION_FLAG])>=5)return;
 const r=await fetch('./data/curated-bank.json',{cache:'no-cache'});
 C.assert(r.ok,'Không thể tải ngân hàng HSB3102E gồm 500 câu tiếng Việt.');
 const payload=await r.json();
 validateVietnamesePayload(payload);
 await transact(s=>s.settings[VIETNAMESE_BANK_SEED_FLAG]
  ?updateVietnameseBankContent(s,payload,mode)
  :installVietnameseBank(s,payload,mode));
}
/* The demo workspace ships a synthetic bank so users can try the app immediately.
 * Real mode always starts completely clean with zero sample data. */
const STARTER_COURSE=COURSE_ID===DEFAULT_COURSE.id&&COURSE.school==='DEMO';
async function seedStarterBank(){
 if(!STARTER_COURSE||mode!=='demo')return;
 if((await read())?.settings?.[STARTER_BANK_FLAG])return;
 const r=await fetch('./data/demo-bank.json',{cache:'no-cache'});
 if(!r.ok)return;
 const payload=await r.json();
 if(payload?.kind!==STARTER_BANK_KIND)return;
 validateStarterPayload(payload);
 await transact(s=>installStarterBank(s,payload));
}
async function cleanRealStarterData(){
 if(!STARTER_COURSE||mode==='demo')return;
 const cur=await read();
 if(!cur)return;
 const hasStarter=(cur.questions||[]).some(q=>String(q.id||'').startsWith('DEMO-'))
  ||(cur.students||[]).some(s=>/^DEMO\d{3}$/.test(String(s.student_id||''))&&s.class_name==='HSB-DEMO')
  ||(cur.exams||[]).some(e=>e.id==='exam-demo'&&e.class_name==='HSB-DEMO');
 if(hasStarter)await transact(s=>purgeUntouchedStarterData(s));
}
async function boot(){
 document.title=`${COURSE_META.label} · Quay câu hỏi | Oral Exam`;
 if(location.protocol==='file:'){$('#boot-message').textContent='Hãy chạy máy chủ cục bộ (npm start), không mở file:// trực tiếp.';return;}
 try{
  const existing=await read();
  if(!existing)await initialize([]);
  try{await seedVietnameseBank();}catch(error){bootError=error;console.error('Bank seed failed',error);}
  try{await cleanRealStarterData();}catch(error){console.error('Starter cleanup failed',error);}
  try{await seedStarterBank();}catch(error){bootError=error;console.error('Starter bank seed failed',error);}
  await refresh();
  const hashId=decodeURIComponent(location.hash.slice(1)||'');
  if(hashId&&S?.questions.some(q=>q.id===hashId&&q.review_status!=='ARCHIVED'&&!q.conversion_required))currentId=hashId;
  render();
  if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});
 }catch(error){bootError=error;$('#boot-message').textContent='Không thể mở ngân hàng: '+error.message;console.error(error);}
}
document.addEventListener('click',async e=>{const el=e.target.closest('[data-act]');if(!el||el.disabled)return;try{await action(el.dataset.act,el);}catch(error){toast(error.message,true);}});
boot();

