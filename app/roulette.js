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
import {usableQuestions,pickNext,filterQuestions,excerpt,pushHistory,shuffleBag,mergeIntoBag,fmtClock} from './roulette-core.js';
import {speakQuestion,stopSpeech} from './speech.js';
import {projectorChannelName,projectorStateKey,scopeProjectorDTO,projectorHref} from './projector-sync.js';
import {createBackup,createRollbackSnapshot} from './backup.js';
import {tr,trf,getLang,setLang,nextLang,langCode,langLabel} from './i18n.js';

const $=s=>document.querySelector(s);
const h=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const decodeHashId=()=>{try{return decodeURIComponent(location.hash.slice(1)||'');}catch{return '';}};
const pad=n=>String(n).padStart(2,'0');
const app=$('#app'),dialog=$('#dialog');
const COURSE=currentCourse();
const COURSE_META=courseDisplayLabel(COURSE,mode);
const APP_VERSION=(document.querySelector('meta[name="app-version"]')?.content||'').trim()||'unknown';
let S=null,currentId='',search='',busy=false,bootError=null,justDrawn=false,timerEnd=0,timerInterval=0,shownLimit=24;
const rIco=paths=>`<svg class="ui-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${R_ICONS[paths]||paths}</svg>`;
const R_ICONS={
 sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32 1.41-1.41"/>',
 moon:'<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z"/>',
 upload:'<path d="M12 16V4m-5 5 5-5 5 5M4 17v3h16v-3"/>',
 download:'<path d="M12 4v12m-5-5 5 5 5-5M4 17v3h16v-3"/>',
 screen:'<rect x="2.5" y="3.5" width="19" height="13" rx="2"/><path d="M8 20.5h8M12 16.5v4"/>',
 sound:'<path d="M11 5 6 9H2v6h4l5 4V5Zm4.5 3.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12"/>',
 soundOff:'<path d="M11 5 6 9H2v6h4l5 4V5Zm4.5 4 5 6m0-6-5 6"/>',
 clock:'<circle cx="12" cy="13" r="8.5"/><path d="M12 8v5l3 2M9 2h6"/>',
 play:'<path d="M7 4.5v15l12-7.5-12-7.5Z"/>',
 stop:'<rect x="6" y="6" width="12" height="12" rx="1.5"/>',
 copy:'<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
 expand:'<path d="M8 3H3v5m13-5h5v5M8 21H3v-5m13 5h5v-5"/>',
 trash:'<path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6"/>'
};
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
  text.id='error-message';text.textContent=msg;dismiss.type='button';dismiss.dataset.act='dismiss-error';dismiss.textContent=tr('Đóng thông báo');
  el.replaceChildren(text,dismiss);el.classList.add('is-open');return;}
 const el=$('#toast');el.textContent=msg;el.classList.add('is-open');clearTimeout(toast.t);toast.t=setTimeout(()=>el.classList.remove('is-open'),3500);
}
function download(name,content,type='application/json'){const url=URL.createObjectURL(new Blob([content],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),15000);}
function modal(title,body,buttons=[]){
 dialog.returnFocus=document.activeElement;
 dialog.innerHTML=`<div class="modalhead"><h2 id="dialog-title">${title}</h2><button type="button" data-act="close" aria-label="${tr('Đóng hộp thoại')}">&times;</button></div><div class="modalbody">${body}<div id="dialog-error" class="error-toast" role="alert"></div></div><div class="modalfoot">${buttons.join('')}<button type="button" data-act="close">${tr('Đóng')}</button></div>`;
 dialog.showModal();
}
function pickFile(accept,fn){const i=document.createElement('input');i.type='file';i.accept=accept;i.hidden=true;i.onchange=async()=>{i.remove();if(!i.files?.length)return;try{await fn(i.files[0]);}catch(e){toast(e.message,true);}};i.addEventListener('cancel',()=>i.remove());document.body.append(i);i.click();}
async function spreadsheetRows(file){return readXlsxRows(new Uint8Array(await file.arrayBuffer()));}

/* ---------- question rendering (reuses the shipped v12 source styles) ---------- */
const inlineCode=s=>h(s).replace(/`([^`]+)`/g,(_,m)=>`<code>${m}</code>`); // m is already escaped — a second h() would print &lt; as text
function tableHTML(t){return `<div class="tablewrap"><table><thead><tr>${(t.headers||[]).map(x=>`<th scope="col">${h(x)}</th>`).join('')}</tr></thead><tbody>${(t.rows||[]).map(r=>`<tr>${r.map(v=>v===null?'<code class="sql-null">NULL</code>':h(v)).join('')}</tr>`).join('')}</tbody></table></div>`;}
function questionHTML(q,fresh=false){
 const lesson=q.integrated?trf('TÍCH HỢP · BÀI {n}',{n:(q.lecture_ids||[]).join(', ')}):trf('BÀI {n}',{n:pad((q.lecture_ids||[1])[0])});
 const gLabel=q.question_group==='A'||q.question_group==='B'?`<span>${h(trf('NHÓM {g}',{g:q.question_group}))}</span>`:'';
 const meta=`<header class="v12-source-meta"><span>${h(lesson)}</span>${gLabel}<span>${h(q.difficulty_label||q.difficulty_band||'')}</span>${q.question_form?`<span>${h(q.question_form)}</span>`:''}<span>${h(q.id)}</span></header>`;
 const prompt=q.prompt_vi||q.task_vi||q.prompt_en||q.task_en||tr('(Câu hỏi chưa có nội dung.)');
 const answerHint=q.response_instructions_vi||q.response_instructions;
 const focus=`<div class="v12-source-focus"><span>${tr('CÂU HỎI')}</span><h2 lang="vi" tabindex="-1">${inlineCode(prompt)}</h2><small>${h(q.topic_vi||q.topic||'')}</small>${answerHint?`<div class="v12-source-answer-hint"><span>${tr('CÁCH TRẢ LỜI')}</span><p>${h(answerHint)}</p></div>`:''}</div>`;
 const context=q.context_vi||q.context?`<section class="v12-source-fact"><h3>${tr('Tình huống')}</h3><p>${h(q.context_vi||q.context)}</p></section>`:'';
 const facts=(q.tables||[]).map(t=>t.kind==='schema'
  ?`<section class="v12-source-fact v12-source-schema"><h3>${h(t.caption_vi||trf('Lược đồ {name}',{name:t.name}))}</h3><span class="v12-source-fact-label">${tr('CÁC CỘT')}</span><div class="v12-source-columns">${(t.headers||[]).map(c=>`<code>${h(c)}</code>`).join('')}</div>${t.note_vi?`<p class="v12-source-note">${h(t.note_vi)}</p>`:''}<p class="v12-source-empty">${tr('Lược đồ không kèm dòng dữ liệu mẫu.')}</p></section>`
  :`<section class="v12-source-fact"><h3>${h(t.caption_vi||t.name||tr('Bảng dữ kiện'))}</h3>${tableHTML(t)}</section>`).join('');
 const sql=q.optional_sql?`<section class="v12-source-fact v12-source-sql"><h3>${q.question_form==='Tìm và sửa lỗi SQL'?tr('SQL cần sửa'):tr('Câu lệnh SQL')}</h3><pre class="sql">${h(q.optional_sql)}</pre></section>`:'';
 const glossary=q.glossary?.length?`<details class="v12-source-glossary"><summary>${trf('Chú giải · {n} mục',{n:q.glossary.length})}</summary><div class="v4-glossary-grid">${q.glossary.map(g=>`<div class="v4-term"><code>${h(g.field)}</code><span lang="vi">${h(g.vi)}</span></div>`).join('')}</div></details>`:'';
 const support=(context||facts||sql||glossary)?`<section class="v12-source-support"><h3>${tr('Dữ kiện hỗ trợ')}</h3>${context}${facts?`<div class="v12-source-tables">${facts}</div>`:''}${sql}${glossary}</section>`:'';
 return `<article class="v12-source-question${fresh?' m-reveal':''}${support?' has-support':''}">${meta}${focus}${support}${fresh?`<span class="rq-seal" aria-hidden="true"><span>${tr('ĐÃ')}</span><span>${tr('RÚT')}</span></span>`:''}</article>`;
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
 const follow=(followVi||followEn)?`<p class="rq-answer-follow"><b>${tr('Gợi mở:')}</b> ${followVi?`<span lang="vi">${h(followVi)}</span>`:''}${followEn&&!followDup?`${followVi?' · ':''}<span lang="en">${h(followEn)}</span>`:''}</p>`:'';
 const warn=mistakes.length?`<p class="rq-answer-note"><b>${tr('Ngộ nhận thường gặp:')}</b> ${mistakes.map(h).join('; ')}</p>`:'';
 return `<details class="rq-answer-panel m-panel m-desk"><summary><span class="rq-answer-title">${tr('Đáp án kỳ vọng')}</span><span class="rq-answer-hint">${tr('Bấm để xem')}</span><span class="v12-answer-badge">${tr('Chỉ giảng viên · Không hiện trên màn chiếu')}</span></summary><div class="rq-answer-body">${body}${follow}${warn}</div></details>`;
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
const DUR=[780,1040,1320],BRAKE=200;
function reelValuesFor(q){
 return [pad((q.lecture_ids||[1])[0]),
  String(q.difficulty_label||q.difficulty_band||'—').split(' ')[0].slice(0,12).toUpperCase(),
  q.id.split('-').slice(-2).join('-')];
}
/* Manga corner index (01/02/03) for every reel: decorative, never read aloud. */
function reelIndexTag(i){return `<span class="m-tag m-omikuji-idx" aria-hidden="true">${pad(i+1)}</span>`;}
function landedReels(values){
 const labels=[tr('BÀI'),tr('MỨC ĐỘ'),tr('MÃ')];
 // Resting offset is a CSS rule on .rq-reel-strip using --reel-h; inline style attributes
 // in markup would be dropped by CSP style-src 'self'.
 const settled=values.every(v=>v!=='—');
 const html=labels.map((l,i)=>`
  <div class="rq-reel m-omikuji is-landed">${reelIndexTag(i)}<span class="rq-reel-label">${l}</span><div class="rq-reel-window is-landed"><div class="rq-reel-strip">${Array.from({length:CELLS},(_,k)=>`<span class="rq-reel-cell${k===CENTER?' is-target':''}">${k===CENTER?h(values[i]):h(SEQ[(k*3+i*2)%SEQ.length])}</span>`).join('')}</div></div></div>`).join('');
 return settled
  ?`<div class="rq-reels" role="img" aria-label="${h(trf('Kết quả quay: Bài {lesson} · Mức độ {level} · Mã {code}',{lesson:values[0],level:values[1],code:values[2]}))}">${html}</div>`
  :`<div class="rq-reels" aria-hidden="true">${html}</div>`;
}
function rollingReels(){
 return `<div class="rq-reels is-rolling" aria-hidden="true">${[tr('BÀI'),tr('MỨC ĐỘ'),tr('MÃ')].map((l,i)=>`
  <div class="rq-reel m-omikuji">${reelIndexTag(i)}<span class="rq-reel-label">${l}</span><div class="rq-reel-window is-spinning"><div class="rq-reel-strip">${Array.from({length:CELLS},(_,k)=>`<span class="rq-reel-cell">${h(SEQ[(k*4+i)%SEQ.length])}</span>`).join('')}</div></div></div>`).join('')}</div>`;
}
/* Scale reel text down in clean CSS classes instead of letting long codes overflow. */
let _measureCtx=null;
function textPixelWidth(text,fontCss){
 try{
  _measureCtx||=document.createElement('canvas').getContext('2d');
  if(!_measureCtx)return String(text).length*12;
  _measureCtx.font=fontCss;
  return _measureCtx.measureText(String(text)).width;
 }catch{return String(text).length*12;}
}
function fitReelLabels(scope=document){
 scope.querySelectorAll('.rq-reel').forEach(reel=>{
  reel.classList.remove('is-fit-sm','is-fit-xs');
  const win=reel.querySelector('.rq-reel-window');
  const target=reel.querySelector('.rq-reel-cell.is-target')||reel.querySelector('.rq-reel-cell');
  if(!win||!target)return;
  const cs=getComputedStyle(target);
  const base=parseFloat(cs.fontSize)||22;
  const w=textPixelWidth(target.textContent,cs.fontWeight+' '+base+'px '+cs.fontFamily);
  const avail=win.clientWidth-20;
  if(w>avail)reel.classList.add(w*0.6>avail?"is-fit-xs":"is-fit-sm");
 });
}
/** Spin the three reels as real odometer strips via WAAPI (no per-frame text swaps,
 *  exact resting offset, CSP-safe). Resolves when the last reel lands; skippable by
 *  click or Escape, instant under prefers-reduced-motion, with a wall-clock watchdog. */
function animateReels(host,values){
 return new Promise(resolve=>{
  const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false;
  const labels=[tr('BÀI'),tr('MỨC ĐỘ'),tr('MÃ')];
  // Build a real long strip per reel with the target cell at the very bottom.
  host.innerHTML=labels.map((l,i)=>{
   const count=30+i*8,targetIndex=count-1;
   const cells=Array.from({length:count},(_,k)=>`<span class="rq-reel-cell${k===targetIndex?' is-target':''}">${h(k===targetIndex?values[i]:SEQ[(k*5+i*3)%SEQ.length])}</span>`).join('');
   return `<div class="rq-reel m-omikuji">${reelIndexTag(i)}<span class="rq-reel-label">${l}</span><div class="rq-reel-window is-spinning"><div class="rq-reel-strip">${cells}</div></div></div>`;
  }).join('');
  const strips=[...host.querySelectorAll('.rq-reel-strip')];
  const windows=[...host.querySelectorAll('.rq-reel-window')];
  const targetIndex=strips.map(s=>s.children.length-1);
  const heights=strips.map(s=>s.children[0]?.getBoundingClientRect().height||68);
  const anims=strips.map(s=>{s.style.transform='translateY(0px)';return null;});
  let settled=false,skipped=false,watchdog=0,tickTimer=0;
  const done=()=>{if(!settled){settled=true;resolve();}};
  const land=i=>{
   const strip=strips[i];if(!strip||strip.dataset.landed)return;strip.dataset.landed='1';
   const endY=-targetIndex[i]*heights[i];
   strip.style.transform=`translateY(${endY}px)`;
   anims[i]?.cancel();
   windows[i].classList.remove('is-spinning');
   windows[i].classList.add('is-landed');
   host.querySelectorAll('.rq-reel')[i]?.classList.add('is-landed');
   const drawStep=document.querySelector('.rq-drawing [data-draw-step="'+i+'"]');
   if(drawStep)drawStep.classList.add('is-done');
   const drawLive=document.querySelector('.rq-drawing [data-draw-live]');
   if(drawLive)drawLive.textContent=i===2?trf('Đã chốt mã {code} — đang mở phiếu…',{code:values[2]}):trf('Đã chốt {what} {value}',{what:[tr('bài'),tr('mức độ'),tr('mã câu')][i],value:values[i]});
   drawSound(i===2?'win':'land');
   if(i===2){stop();fitReelLabels(host);done();}
  };
  const stop=()=>{clearTimeout(watchdog);clearInterval(tickTimer);window.removeEventListener('keydown',onKey);document.removeEventListener('visibilitychange',onVisible);};
  const setSkipped=()=>{if(settled)return;skipped=true;[0,1,2].forEach(land);};
  const onKey=e=>{if(e.key==='Escape'){e.preventDefault();setSkipped();}};
  const onVisible=()=>{if(document.visibilityState==='visible')setSkipped();};
  window.addEventListener('keydown',onKey);
  document.addEventListener('visibilitychange',onVisible);
  host.addEventListener('click',setSkipped,{once:true});
  if(reduced||!strips.length){[0,1,2].forEach(land);return;}
  const easings=['cubic-bezier(0.12,0.78,0.16,1)','cubic-bezier(0.11,0.8,0.16,1)','cubic-bezier(0.1,0.82,0.16,1.04)'];
  strips.forEach((strip,i)=>{
   const endY=-targetIndex[i]*heights[i];
   const anim=strip.animate(
    [{transform:'translateY(0px)'},{transform:`translateY(${endY}px)`}],
    {duration:DUR[i]+BRAKE,easing:easings[i],fill:'forwards'}
   );
   anims[i]=anim;
   anim.onfinish=()=>land(i);
  });
  fitReelLabels(host);
  tickTimer=setInterval(()=>{if(!settled&&!skipped)drawSound('tick');},105);
  watchdog=setTimeout(()=>{skipped=true;[0,1,2].forEach(land);},Math.max(...DUR)+BRAKE+600);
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
const projSync=typeof BroadcastChannel!=='undefined'?new BroadcastChannel(projectorChannelName(COURSE_ID,mode)):null;
const PROJ_STATE_KEY=projectorStateKey(COURSE_ID,mode);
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
  student_name:tr('Quay câu hỏi nhanh'),student_id:'',attempt_no:1
 };
  Object.assign(dto,scopeProjectorDTO(dto,{courseId:COURSE_ID,mode}));
 projSync?.postMessage(dto);
 try{localStorage.setItem(PROJ_STATE_KEY,JSON.stringify(dto));}catch{}
}
if(projSync)projSync.onmessage=e=>{if(e.data?.type==='ready')syncToProjector();};

/* ---------- spin ---------- */
function prefersReducedMotion(){
 return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false;
}
/** Calm "drawing" panel shown inside the hero card while the reels spin, so the
 *  question area never collapses into an empty gap and each locked axis reports live. */
function drawingHTML(q){
 const lesson=q.integrated?trf('Tích hợp · Bài {n}',{n:(q.lecture_ids||[]).join(', ')}):trf('Bài {n}',{n:pad((q.lecture_ids||[1])[0])});
 return `<div class="rq-drawing" data-drawing>
  <div class="rq-drawing-head"><span class="rq-drawing-eyebrow">${tr('Đang rút phiếu')}</span><span class="rq-drawing-cycle">${h(trf('{lesson} · Không lặp trong vòng',{lesson}))}</span></div>
  <h3 class="rq-drawing-title">${tr('Ba trục omikuji đang lăn')}</h3>
  <div class="rq-drawing-steps" aria-hidden="true">
   ${[tr('BÀI'),tr('MỨC ĐỘ'),tr('MÃ CÂU')].map((label,i)=>`<span class="rq-draw-step" data-draw-step="${i}"><i></i>${label}</span>`).join('')}
  </div>
  <p class="rq-drawing-live" data-draw-live role="status" aria-live="polite">${tr('Đang khoá kết quả…')}</p>
  <p class="rq-drawing-hint"><kbd>Esc</kbd> ${tr('hoặc chạm để dừng sớm')}</p>
 </div>`;
}
/** Compact echo of the three drawn axes above the question so the result stays
 *  readable after the reels scroll out of view. */
function drawnStripHTML(q,fresh){
 const [lesson,diff,id]=reelValuesFor(q);
 return `<div class="rq-drawn-strip${fresh?' is-fresh':''}" aria-hidden="true"><span>${h(trf('Bài {n}',{n:lesson}))}</span><i></i><span>${h(trf('Mức độ {n}',{n:diff}))}</span><i></i><span>${h(trf('Mã {n}',{n:id}))}</span></div>`;
}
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
   if(!ids.length)throw new Error(tr('Ngân hàng chưa có câu hỏi để quay. Hãy nạp câu hỏi trước.'));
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
  C.assert(q,tr('Câu vừa quay không còn trong ngân hàng.'));
  currentId=picked;
  justDrawn=true;
  // Broadcast a question-free rolling cue so an open projector tab lights up & spins in sync.
  const rollCue={
   type:'rolling',phase:'spinning',slot:1,total_slots:1,
   lecture_ids:q.lecture_ids||[1],topic_vi:q.topic_vi||q.topic||'',
   question_id:q.id,values:reelValuesFor(q),
   student_name:tr('Quay câu hỏi nhanh'),student_id:'',preview:false
  };
  Object.assign(rollCue,scopeProjectorDTO(rollCue,{courseId:COURSE_ID,mode}));
  projSync?.postMessage(rollCue);
  try{localStorage.setItem(PROJ_STATE_KEY,JSON.stringify(rollCue));}catch{}
  // In-place reveal: reels roll inside the hero, the result never turns into a modal.
  const cardHost=hero.querySelector('.rq-card');
  const reelsHost=hero.querySelector('.rq-reel-host');
  const drawValues=reelValuesFor(q);
  hero.classList.add('is-rolling');
  if(cardHost){cardHost.hidden=false;cardHost.classList.add('is-drawing');cardHost.innerHTML=drawingHTML(q);}
  if(reelsHost)reelsHost.innerHTML=rollingReels();
  await animateReels(reelsHost,drawValues);
  // A brief beat lets the landed values register before the slip opens.
  if(!prefersReducedMotion())await new Promise(resolve=>setTimeout(resolve,240));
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
  if(left<=0){stopTimer();toast(tr('Hết 2 phút — câu trả lời vẫn tiếp tục.'));return;}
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
 const shown=results.slice(0,shownLimit);
 const qById=new Map(usable.map(u=>[u.id,u]));
 const history=(S.settings?.roulette_history||[]).filter(x=>qById.has(x.id)&&x.id!==currentId);
 const historyChips=history.length?`<div class="rq-history m-history" aria-label="${tr('Các câu vừa quay trước đó')}"><span class="rq-history-label">${tr('VỪA QUAY:')}</span>${history.slice(0,6).map(x=>`<button type="button" class="rq-history-chip" data-act="view" data-id="${h(x.id)}" title="${h(excerpt(qById.get(x.id),90))}">${h(x.id.split('-').slice(-2).join('-'))}</button>`).join('')}</div>`:'';
 const bagEmpty=usable.length>0&&!bag.length;
 app.innerHTML=`<div class="rq-page">
  <header class="rq-topbar">
   <div class="rq-brand"><img src="icon.svg" width="32" height="32" alt=""><div><strong>Oral Exam</strong><span>${h(COURSE_META.label)} · ${tr('Bàn quay vấn đáp')}</span></div></div>
   <div class="rq-top-actions">
    ${mode==='demo'?`<span class="rq-chip rq-chip-demo">${tr('Dùng thử')}</span>`:''}
    <div class="rq-tool-group" role="group" aria-label="${tr('Hiển thị và âm thanh')}">
     <button type="button" class="rq-btn rq-btn-ghost rq-theme-toggle" data-act="theme" aria-pressed="${getTheme()==='dark'}" aria-label="${getTheme()==='dark'?tr('Chuyển sang giao diện sáng'):tr('Chuyển sang giao diện tối')}" title="${getTheme()==='dark'?tr('Chuyển sang giao diện sáng'):tr('Chuyển sang giao diện tối')}">${rIco(getTheme()==='dark'?'moon':'sun')}<span>${getTheme()==='dark'?tr('Tối'):tr('Sáng')}</span></button><button type="button" class="rq-btn rq-btn-ghost" data-act="lang" aria-label="${tr('Ngôn ngữ hiển thị')}: ${langLabel()}" title="${tr('Ngôn ngữ hiển thị')}: ${langLabel()}">${langCode()}</button>
     <button type="button" class="rq-btn rq-btn-ghost" data-act="sound" aria-pressed="${soundEnabled()}" aria-label="${soundEnabled()?tr('Tắt âm thanh quay'):tr('Bật âm thanh quay')}" title="${soundEnabled()?tr('Âm thanh quay đang bật — bấm để tắt'):tr('Âm thanh quay đang tắt — bấm để bật')}">${rIco(soundEnabled()?'sound':'soundOff')}<span>${soundEnabled()?tr('Âm thanh'):tr('Tắt tiếng')}</span></button>
    </div>
    <div class="rq-tool-group" role="group" aria-label="${tr('Tệp ngân hàng')}">
     <button type="button" class="rq-btn rq-btn-ghost" data-act="import-bank" title="${tr('Nạp file câu hỏi (JSON, CSV hoặc Excel)')}" aria-label="${tr('Nạp file câu hỏi')}">${rIco('upload')}<span>${tr('Nạp file')}</span></button>
     <button type="button" class="rq-btn rq-btn-ghost" data-act="download-bank" title="${tr('Xuất ngân hàng câu hỏi ra file')}" aria-label="${tr('Xuất ngân hàng câu hỏi')}">${rIco('download')}<span>${tr('Xuất')}</span></button>${usable.length?`<button type="button" class="rq-btn rq-btn-ghost rq-btn-danger" data-act="clear-bank" title="${tr('Xóa toàn bộ câu hỏi trong ngân hàng')}" aria-label="${tr('Xóa toàn bộ câu hỏi')}">${rIco('trash')}<span>${tr('Xóa ngân hàng')}</span></button>`:''}
    </div>
    <button type="button" class="rq-btn ${mode==='demo'?'rq-btn-demo is-active':'rq-btn-ghost'}" data-act="toggle-demo" title="${mode==='demo'?tr('Quay lại ngân hàng dữ liệu thật'):tr('Chuyển sang không gian dùng thử tách biệt')}">${mode==='demo'?tr('Thoát dùng thử'):tr('Dùng thử')}</button>
    <button type="button" class="rq-btn rq-btn-projector" data-act="open-projector" title="${tr('Mở màn chiếu cho sinh viên')}">${rIco('screen')}<span>${tr('Màn chiếu')}</span></button>
    <button type="button" class="rq-btn rq-btn-ghost rq-btn-studio" data-act="goto-studio" title="${tr('Ngân hàng, lớp, đợt thi, chấm điểm, màn chiếu')}">Studio →</button>
   </div>
  </header>
  <main id="content" class="rq-main" tabindex="-1">
   <section class="rq-hero m-panel${q?' has-question':''}" aria-label="${tr('Câu hỏi đang xem')}">
    <div class="rq-hero-top"><h1>${mode==='demo'?tr('Quay dùng thử'):tr('Quay câu hỏi')}</h1><span class="rq-hero-tip"><kbd>Space</kbd> ${tr('Quay')} · <kbd>Esc</kbd> ${tr('Dừng')}</span></div>
    <div class="rq-reel-host">${landedReels(values)}</div>
    <div class="rq-card${justDrawn?' is-just-drawn':''}">${q?`<div class="rq-live" aria-live="polite" aria-atomic="true">${drawnStripHTML(q,justDrawn)}${questionHTML(q,justDrawn)}</div>${instructorAnswerHTML(q)}`:`
     <div class="rq-empty">
      <h2 class="m-prompt">${usable.length?tr('Sẵn sàng rút câu'):tr('Nạp câu hỏi để bắt đầu')}</h2>
      <p>${usable.length?tr('Mỗi lượt rút một câu. Câu đã rút sẽ không lặp lại trong vòng này.'):tr('Nạp JSON, CSV hoặc Excel. Hoặc bấm Dùng thử để xem trước.')}</p>
      ${usable.length?'':`${bootError?`<div class="rq-boot-warn">${h(trf('Không nạp được bộ câu hỏi sẵn có: {error}',{error:bootError.message}))}</div>`:''}<div class="btnrow"><button type="button" class="rq-btn rq-btn-primary" data-act="import-bank">${tr('Nạp câu hỏi')}</button><button type="button" class="rq-btn rq-btn-ghost" data-act="toggle-demo">${tr('Dùng thử')}</button></div>`}
     </div>`}</div>
    ${q?`<div class="rq-card-actions">
     <button type="button" class="rq-btn rq-btn-ghost" data-act="timer">${rIco('clock')}<span>${timerEnd?trf('{clock} · Dừng',{clock:fmtClock(timerLeft())}):tr('Hẹn giờ 2 phút')}</span></button>
     <button type="button" class="rq-btn rq-btn-ghost" data-act="speak">${rIco('play')}<span>${tr('Đọc to')}</span></button>
     <button type="button" class="rq-btn rq-btn-ghost" data-act="stop-speech">${rIco('stop')}<span>${tr('Dừng đọc')}</span></button>
     <button type="button" class="rq-btn rq-btn-ghost" data-act="copy">${rIco('copy')}<span>${tr('Sao chép')}</span></button>
     <button type="button" class="rq-btn rq-btn-ghost" data-act="cinema">${rIco('expand')}<span>${tr('Toàn màn hình')}</span></button>
    </div>`:''}
    <div class="rq-actions">
     <button type="button" class="rq-spin m-cta" data-act="spin" ${usable.length&&!busy?'':'disabled'}>
      <svg class="rq-spin-svg" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.34 5.66"/><path d="M20 4v7h-7"/></svg><span>${bagEmpty?tr('Xáo vòng mới'):(q?tr('Quay câu khác'):tr('Quay câu'))}</span>
     </button>
     ${usable.length?`<p class="rq-cycle">${bag.length?trf('Còn <b>{n}</b>/{total} câu trong vòng · <kbd>Space</kbd>',{n:bag.length.toLocaleString('vi-VN'),total:usable.length.toLocaleString('vi-VN')}):tr('Hết vòng · quay để xáo vòng mới')}</p>`:''}
    </div>
    ${historyChips}
   </section>
   ${usable.length?`
   <section class="rq-library m-panel m-sheet" aria-label="${tr('Ngân hàng câu hỏi')}">
    <div class="rq-library-head">
     <h2>${tr('Ngân hàng câu')} <span class="rq-count">${results.length.toLocaleString('vi-VN')}</span></h2>
     <div class="rq-search">${search?`<button type="button" class="rq-search-clear" data-act="clear-search" aria-label="${tr('Xoá tìm kiếm')}">×</button>`:''}<input id="rq-search" type="search" value="${h(search)}" placeholder="${tr('Tìm nội dung hoặc mã câu ( / )')}" aria-label="${tr('Tìm câu hỏi')}"></div>
    </div>
    <div class="rq-list" role="list">
     ${shown.map(x=>`<div class="rq-row${x.id===currentId?' is-current':''}" role="listitem" data-act="view" data-id="${h(x.id)}" ${x.id===currentId?'aria-current="true"':''} title="${tr('Xem câu này')}">
       <span class="rq-row-id">${h(x.id)}</span>
       <span class="rq-row-meta">${x.integrated?tr('Tích hợp'):trf('Bài {n}',{n:pad((x.lecture_ids||[1])[0])})}${x.question_form||x.difficulty_label?` · ${h(x.question_form||x.difficulty_label)}`:x.question_group==='A'||x.question_group==='B'?` · ${trf('Nhóm {g}',{g:h(x.question_group)})}`:''}</span>
       <span class="rq-row-text">${h(excerpt(x))}</span>
       <button type="button" class="rq-row-view" data-act="view" data-id="${h(x.id)}" ${x.id===currentId?'disabled':''}>${x.id===currentId?tr('Đang xem'):tr('Xem')}</button>
      </div>`).join('')||`<p class="rq-list-empty">${trf('Không có câu nào khớp “{q}”.',{q:h(search)})}</p>`}
     ${results.length>shown.length?`<div class="rq-list-more"><span>${trf('Đang hiện {shown} / {total} câu',{shown:shown.length,total:results.length.toLocaleString('vi-VN')})}</span><button type="button" class="rq-btn rq-btn-ghost" data-act="more-bank">${tr('Hiện thêm 48 câu')}</button></div>`:''}
    </div>
   </section>`:''}
  </main>
  ${timerEnd?`<div class="rq-timer-float m-timer" role="timer" aria-label="${tr('Thời gian trả lời còn lại')}"><b>${fmtClock(timerLeft())}</b><span>${tr('còn lại')}</span></div>`:''}
  <footer class="rq-foot">
   <button type="button" class="rq-link" data-act="reset-cycle">${tr('Xáo vòng mới')}</button>${S.settings?.roulette_history?.length||S.settings?.roulette_last?`<span class="rq-sep">·</span><button type="button" class="rq-link rq-link-danger" data-act="reset-history">${tr('Đặt lại lịch sử quay')}</button>`:''}
   <span class="rq-sep">·</span>
   <button type="button" class="rq-link" data-act="backup">${tr('Sao lưu dữ liệu')}</button>
   <span class="rq-sep">·</span>
   <a class="rq-link" href="index.html">${tr('Studio (lớp · chấm điểm · màn chiếu)')}</a>
   <span class="rq-sep">·</span>
   <a class="rq-link" href="${mode==='demo'?'./roulette.html':'./roulette.html?demo=1'}">${mode==='demo'?tr('Chuyển sang dữ liệu thật'):tr('Dùng thử với dữ liệu mẫu')}</a>
   <span class="rq-foot-note">${tr('Dữ liệu lưu trên trình duyệt này.')}</span>
  </footer>
 </div>
 <div class="rq-cinema-bar"><button type="button" class="rq-btn" data-act="exit-cinema">${tr('⤡ Thoát toàn màn hình (Esc)')}</button><span>${tr('Space: quay câu khác')}</span></div>`;
 const searchInput=$('#rq-search');
 if(searchInput){
  searchInput.addEventListener('input',()=>{
   search=searchInput.value;
   shownLimit=24;
   if(busy)return; // the spin's render will filter with the latest query
   const sel=searchInput.selectionStart;
   render();
   const again=$('#rq-search');if(again){again.focus();try{again.setSelectionRange(sel,sel);}catch{}}
  });
  if(search)searchInput.focus();
 }
 fitReelLabels(app);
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
const importErrorVi=e=>tr(IMPORT_ERROR_VI[String(e?.message||e)]||String(e?.message||e));
async function action(act,el){
 if(act==='theme'){toggleTheme();return;}
 if(act==='lang'){setLang(nextLang());if(S&&!busy)render();return;}
 if(act==='sound'){rememberSound(!soundEnabled());if(!busy)render();return;}
 if(act==='open-projector'){syncToProjector();window.open(projectorHref({courseId:COURSE_ID,mode}),'_blank','noopener');return;}
 if(act==='goto-studio'){stopSpeech();location.assign(courseUrl(COURSE_ID,{demo:mode==='demo',page:'index.html'})+'#home');return;}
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
 if(act==='clear-search'){search='';shownLimit=24;render();$('#rq-search')?.focus();return;}
 if(act==='more-bank'){shownLimit+=48;render();return;}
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
  toast(trf('Đã xáo vòng mới: {n} câu, chưa câu nào được hiện.',{n:count.toLocaleString('vi-VN')}));
  return;
 }
 /* Scoped delete actions. Each dialog names the exact scope and the counts it
  * affects; the record-deleting step downloads a rollback snapshot first. */
 if(act==='clear-bank'){
  if(busy)return; // a render mid-spin would detach the animating reels
  const p=C.clearQuestionsPlan(S);C.assert(p.questions,tr('Ngân hàng đang trống.'));
  modal(tr('Xóa toàn bộ câu hỏi'),`<div class="note error">${trf('<b>{n} câu hỏi</b> sẽ bị xóa khỏi ngân hàng.',{n:p.questions.toLocaleString('vi-VN')})}${p.history?` ${trf('Kèm theo <b>{n}</b> lượt trong lịch sử quay và vòng quay hiện tại.',{n:p.history})}`:` ${tr('Lịch sử quay được đặt lại.')}`}</div><p><b>${tr('Giữ nguyên:')}</b> ${trf('{sv} sinh viên, {ex} đợt thi, {at} lượt thi và toàn bộ điểm.',{sv:p.studentsKept.toLocaleString('vi-VN'),ex:p.examsKept,at:p.attemptsKept})}</p><p class="tiny muted">${tr('Trước khi xóa, ứng dụng tự tải một bản sao hoàn tác (file JSON). Sau khi xóa, nạp ngân hàng mới bằng nút “Nạp câu hỏi”.')}</p>`,
   [`<button type="button" class="rq-btn rq-btn-danger" data-act="confirm-clear-bank">${trf('Xóa {n} câu hỏi',{n:p.questions.toLocaleString('vi-VN')})}</button>`]);
  return;
 }
 if(act==='confirm-clear-bank'){
  const removed=C.clearQuestionsPlan(S).questions;
  const current=await read();
  const rollback=await createRollbackSnapshot(current,{mode,courseId:COURSE_ID,appVersion:APP_VERSION});
  download(`${COURSE_ID}_Rollback_BeforeClearQuestions_${mode}_${new Date().toISOString().replace(/[:.]/g,'-')}.json`,JSON.stringify(rollback,null,2));
  await transact(s=>C.clearQuestions(s,{rollbackChecksum:rollback.checksum}));
  currentId='';justDrawn=false;dialog.close();await refresh();render();
  toast(trf('Đã xóa {n} câu hỏi và đặt lại lịch sử quay. Bản sao hoàn tác đã được tải về.',{n:removed.toLocaleString('vi-VN')}));
  return;
 }
 if(act==='reset-history'){
  const p=C.resetDrawHistoryPlan(S);C.assert(p.history||p.bag||p.last,tr('Lịch sử quay đang trống.'));
  modal(tr('Đặt lại lịch sử quay'),`<p>${trf('<b>{n}</b> lượt trong lịch sử quay{cycle} sẽ bị xóa.',{n:p.history,cycle:p.cycle?` ${trf('và vòng quay hiện tại (còn {n} câu)',{n:p.bag.toLocaleString('vi-VN')})}`:''})} ${tr('Bàn quay bắt đầu một vòng mới với toàn bộ câu hỏi.')}</p><div class="note ok">${tr('Không xóa câu hỏi, lượt thi hay điểm.')}</div>`,
   [`<button type="button" class="rq-btn rq-btn-primary" data-act="confirm-reset-history">${tr('Đặt lại lịch sử quay')}</button>`]);
  return;
 }
 if(act==='confirm-reset-history'){
  await transact(s=>C.resetDrawHistory(s));
  currentId='';justDrawn=false;dialog.close();await refresh();render();
  toast(tr('Đã đặt lại lịch sử quay. Bàn quay bắt đầu một vòng mới.'));
  return;
 }
 if(act==='speak'){
  const q=currentQuestion();C.assert(q,tr('Chưa có câu hỏi nào được hiển thị.'));
  const text=(q.prompt_vi||q.task_vi||q.prompt_en||q.task_en||'').trim();
  C.assert(text,tr('Câu hỏi này chưa có nội dung để đọc.'));
  const lang=/[ăâđêôơưáàảãạắằẳẵặấầẩẫậéèẻẽẹếềểễệíìỉĩịóòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵ]/i.test(text)?'vi':'en';
  const engine=await speakQuestion(text,lang);
  if(engine==='browser')toast(tr('Đang đọc bằng giọng trình duyệt.'));
  else if(engine!=='cancelled')toast(tr('Đang đọc câu hỏi…'));
  return;
 }
 if(act==='stop-speech'){stopSpeech();toast(tr('Đã dừng đọc.'));return;}
 if(act==='copy'){
  const q=currentQuestion();C.assert(q,tr('Chưa có câu hỏi nào được hiển thị.'));
  const parts=[q.prompt_vi||q.task_vi||q.prompt_en||q.task_en||''];
  if(q.context_vi||q.context)parts.unshift(trf('Tình huống: {ctx}',{ctx:(q.context_vi||q.context)}));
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
   C.assert(ok,tr('Không sao chép nội dung. Hãy bấm lại sau khi chuyển sang trang này.'));
  }
  toast(tr('Đã sao chép nội dung câu hỏi.'));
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
  if($('#import-mode')?.value==='replace'){
   // One transaction: the current bank and its draw history go, and the validated
   // file questions come in. A rollback snapshot is downloaded first.
   const ready=dialog.importReplaceQuestions||[];
   if(!ready.length)return;
   const current=await read();
   const rollback=await createRollbackSnapshot(current,{mode,courseId:COURSE_ID,appVersion:APP_VERSION});
   download(`${COURSE_ID}_Rollback_BeforeBankReplace_${mode}_${new Date().toISOString().replace(/[:.]/g,'-')}.json`,JSON.stringify(rollback,null,2));
   await transact(s=>{
    C.clearQuestions(s,{rollbackChecksum:rollback.checksum});
    for(const raw of ready)s.questions.push({...raw,version:Number(raw.version)||1,updated_at:C.now(),review_status:'APPROVED',approved_by:s.settings?.examiner||'Giảng viên',approved_at:C.now()});
    C.event(s,'BANK_IMPORTED',{filename:dialog.importFile,created:ready.length,replaced_bank:true});
   });
   currentId='';dialog.close();await refresh();render();
   toast(trf('Đã thay thế ngân hàng bằng {n} câu từ file. Bản sao hoàn tác đã được tải về.',{n:ready.length.toLocaleString('vi-VN')}));
   return;
  }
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
    // Newly loaded questions join the running cycle at random positions, not as a
    // file-order run at its tail.
    s.settings.roulette_bag=mergeIntoBag(s.settings.roulette_bag,addedIds);
   }
   C.event(s,'BANK_IMPORTED',{filename:dialog.importFile,created:added});
  });
  dialog.close();await refresh();render();
  toast(added?trf('Đã nạp {n} câu mới vào ngân hàng.',{n:added}):tr('Không có câu mới nào được nạp (mã đã tồn tại hoặc dữ liệu lỗi).'),!added);
  return;
 }
 if(act==='download-bank'){
  const bank=S.questions.filter(q=>q.review_status!=='ARCHIVED');
  C.assert(bank.length,tr('Ngân hàng đang trống.'));
  download(`${COURSE_ID}_QuestionBank_${new Date().toISOString().slice(0,10)}.json`,
   JSON.stringify({schema_version:C.SCHEMA_VERSION,kind:'QUESTION_BANK_EXPORT',course_id:COURSE_ID,exported_at:C.now(),questions:bank},null,2));
  toast(trf('Đã tải {n} câu (không kèm điểm hay dữ liệu lượt thi).',{n:bank.length}));
  return;
 }
 if(act==='backup'){
  await transact(s=>{s.settings.last_backup_export=C.now();C.event(s,'BACKUP_EXPORTED',{mode});});
  await refresh();
   const backup=await createBackup(S,{mode,courseId:COURSE_ID,appVersion:APP_VERSION,exportedAt:C.now()});
  download(`${COURSE_ID}_Backup_${mode}_${new Date().toISOString().replace(/[:.]/g,'-')}.json`,
    JSON.stringify(backup,null,2));
   toast(trf('Đã tạo file backup v2 có checksum SHA-256 ({n} câu hỏi). Hãy kiểm tra thư mục tải xuống.',{n:backup.counts.questions}));
  return;
 }
}
function importBank(){
 pickFile('.json,.csv,.xlsx',async file=>{
  let parsed;
  try{parsed=/\.xlsx$/i.test(file.name)?C.parseBankRows(await spreadsheetRows(file),file.name):C.parseBank(await file.text(),file.name);}
  catch(e){toast(trf('Không đọc được file “{name}”: {error}',{name:h(file.name),error:importErrorVi(e)}),true);return;}
  const existing=new Set(S.questions.map(q=>q.id));
  const fresh=parsed.questions.filter(q=>!existing.has(q.id));
  const valid=fresh.filter(q=>C.validateQuestion(q,false).length===0);
  const invalid=fresh.length-valid.length;
  const withAnswer=parsed.questions.filter(q=>C.questionAnswers(q).length>0).length;
  const validAll=parsed.questions.filter(q=>C.validateQuestion(q,false).length===0);
  const body=`<p>${trf('<b>{total}</b> câu trong file (<b>{withAns}</b> câu có đáp án) · <b>{valid}</b> câu mới sẽ nạp · <b>{skipped}</b> bỏ qua (mã đã có hoặc lỗi cấu trúc)',{total:parsed.questions.length,withAns:withAnswer,valid:valid.length,skipped:parsed.questions.length-valid.length})}</p>`
   +`<div class="field"><label for="import-mode">${tr('Cách nạp')}</label><select id="import-mode"><option value="append">${tr('Thêm vào ngân hàng hiện có')}</option><option value="replace">${tr('Thay thế toàn bộ ngân hàng hiện có')}</option></select></div><div class="note error" id="import-replace-note" hidden>${trf('Xóa <b>{n}</b> câu hỏi hiện có và lịch sử quay, rồi nạp <b>{m}</b> câu hợp lệ từ file. Điểm và lượt thi đã chốt được giữ nguyên. Ứng dụng tự tải một bản sao hoàn tác trước khi thay thế.',{n:S.questions.length.toLocaleString('vi-VN'),m:validAll.length.toLocaleString('vi-VN')})}</div>`
   +`<p class="tiny muted">${tr('Đáp án là tùy chọn (có hay không đều nạp được và chỉ hiện cho giảng viên).')}</p><p class="tiny muted" id="import-append-note">${tr('Mã đã tồn tại không bị ghi đè — ngân hàng cũ giữ nguyên.')}</p>`
   +(invalid||parsed.errors.length?`<div class="importerrors">${[...parsed.errors.slice(0,8),invalid?trf('{n} câu mới bị bỏ vì thiếu cấu trúc bắt buộc (id, bài học, nhóm, nội dung).',{n:invalid}):''].filter(Boolean).map(h).join('<br>')}</div>`:'')
   +`<div class="tablewrap"><table><caption>${tr('10 câu đầu sẽ nạp')}</caption><thead><tr><th>${tr('Mã')}</th><th>${tr('Chủ đề')}</th><th>${tr('Nội dung')}</th><th>${tr('Đáp án (GV)')}</th></tr></thead><tbody>${valid.slice(0,10).map(x=>{const ans=C.questionAnswers(x);const ansText=ans.length?(ans[0].vi||ans[0].en):'';return `<tr><td>${h(x.id)}</td><td>${h(x.topic_vi||x.topic||'—')}</td><td>${h(excerpt(x,90))}</td><td>${ansText?h(ansText.length>72?ansText.slice(0,71)+'…':ansText):'<span class="muted">—</span>'}</td></tr>`;}).join('')}</tbody></table></div>`;
  modal(tr('Xem trước ngân hàng nạp vào'),body,[`<button type="button" class="rq-btn rq-btn-primary" data-act="confirm-import-bank" ${valid.length?'':'disabled'}>${trf('Nạp {n} câu mới',{n:valid.length})}</button>`]);
  dialog.importQuestions=valid;dialog.importFile=file.name;dialog.importReplaceQuestions=validAll;
  $('#import-mode')?.addEventListener('change',ev=>{
   const replace=ev.target.value==='replace';$('#import-replace-note').hidden=!replace;const appendNote=$('#import-append-note');if(appendNote)appendNote.hidden=replace;
   const b=$('[data-act="confirm-import-bank"]');
   if(b){b.textContent=replace?trf('Thay thế ngân hàng bằng {n} câu',{n:validAll.length.toLocaleString('vi-VN')}):trf('Nạp {n} câu mới',{n:valid.length});b.disabled=replace?!validAll.length:!valid.length;}
  });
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
 const hashId=decodeHashId();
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
 C.assert(r.ok,tr('Không thể tải ngân hàng HSB3102E gồm 500 câu tiếng Việt.'));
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
 document.title=`${COURSE_META.label} · ${tr('Quay câu hỏi')} | Oral Exam`;
 if(location.protocol==='file:'){$('#boot-message').textContent=tr('Hãy chạy máy chủ cục bộ (npm start), không mở file:// trực tiếp.');return;}
 try{
  const existing=await read();
  if(!existing)await initialize([]);
  try{await seedVietnameseBank();}catch(error){bootError=error;console.error('Bank seed failed',error);}
  try{await cleanRealStarterData();}catch(error){console.error('Starter cleanup failed',error);}
  try{await seedStarterBank();}catch(error){bootError=error;console.error('Starter bank seed failed',error);}
  await refresh();
   const hashId=decodeHashId();
  if(hashId&&S?.questions.some(q=>q.id===hashId&&q.review_status!=='ARCHIVED'&&!q.conversion_required))currentId=hashId;
  render();
  if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});
 }catch(error){bootError=error;$('#boot-message').textContent=trf('Không thể mở ngân hàng: {error}',{error:error.message});console.error(error);}
}
document.addEventListener('click',async e=>{const el=e.target.closest('[data-act]');if(!el||el.disabled)return;try{await action(el.dataset.act,el);}catch(error){toast(error.message,true);}});
boot();

