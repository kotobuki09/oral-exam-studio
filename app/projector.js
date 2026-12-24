const PROJ_SCENES=['DATA','QUALITY','MODELS','RELATIONS','NORMALIZE','SQL','ANALYTICS','GOVERNANCE'];
/* Projection screen for the candidate.
 *
 * Runs in its own browser tab, opened from the instructor console. It receives a
 * whitelisted DTO over a BroadcastChannel and renders:
 *   - a roulette reveal when a question is drawn
 *   - the question in Vietnamese and English, side by side
 *   - synthesized sound cues (spin, land, time-up)
 *   - a countdown timer kept in step with the instructor console
 *   - spoken question text (Vietnamese first, then English) through the browser voice
 *
 * It imports neither the question bank nor the database, and the DTO never carries
 * rubrics, key points or answers. Nothing here can reveal an answer.
 */
const token=location.hash.slice(1);
const channel=token?new BroadcastChannel(token):null;
const sharedChannel=typeof BroadcastChannel!=='undefined'?new BroadcastChannel('oral-exam-projector-sync'):null;
const SHARED_STATE_KEY='oral-exam-projector-state';
const PREVIEW_QUESTION={
 type:'question',preview:true,source_bank:'HSB3102E_500_VI',slot:1,total_slots:2,
 question_id:'MẪU-01',lecture_ids:[4],question_group:'A',difficulty_label:'Khởi động',
 question_form:'Giải thích truy vấn SQL',topic_vi:'NOT EXISTS · tìm sản phẩm chưa bán',integrated:false,
 prompt_vi:'Sản phẩm nào chưa xuất hiện trong đơn hàng? Hãy giải thích truy vấn SQL.',
 instructions_vi:'Nêu điều kiện khớp giữa hai bảng và giải thích vì sao sản phẩm chưa bán được giữ lại.',
 tables:[
  {kind:'data',caption_vi:'Products · mỗi dòng là một sản phẩm',headers:['ProductID','ProductName'],rows:[['P01','Sổ'],['P02','Bút'],['P03','Thước']]},
  {kind:'data',caption_vi:'OrderItems · sản phẩm trong đơn',headers:['OrderID','ProductID'],rows:[['O01','P01'],['O02','P01']]}
 ],glossary:[],sql:'SELECT p.ProductID, p.ProductName\nFROM Products AS p\nWHERE NOT EXISTS (\n  SELECT 1\n  FROM OrderItems AS oi\n  WHERE oi.ProductID = p.ProductID\n);',time:{remaining:120,end_at:null},paused:false,student_name:'Cả lớp',student_id:''
};

const PROJECTOR_ALLOWED_KEYS=['type','preview','phase','values','slot','total_slots','question_id','lecture_ids','source_bank','question_group','difficulty_label','question_form','topic_vi','integrated','title_en','title_vi','case_intro_en','case_intro_vi','task_en','task_vi','tables','glossary','prompt','prompt_en','prompt_vi','context','context_vi','instructions','instructions_vi','table','sql','diagram','time','paused','student_name','student_id','attempt_no'];
function sanitizeProjectorDTO(d){
 if(!d||typeof d!=='object')return null;
 const out={};
 for(const k of PROJECTOR_ALLOWED_KEYS){if(Object.prototype.hasOwnProperty.call(d,k))out[k]=d[k];}
 return out;
}

let payload=(()=>{
 try{
  const raw=localStorage.getItem(SHARED_STATE_KEY);
  if(raw){
   const parsed=sanitizeProjectorDTO(JSON.parse(raw));
   if(parsed&&parsed.type==='question')return parsed;
  }
 }catch{}
 return {...PREVIEW_QUESTION};
})();
let lastKey='';
let phase='waiting';          // waiting | rolling | question
let spokenFor='';             // question id already spoken, so we never repeat
let timerRaf=0;
let timeUpAnnounced=false;
const DRAW_SOUND_KEY='hsb-draw-sound-optin';
function storedSoundEnabled(){try{return localStorage.getItem(DRAW_SOUND_KEY)!=='no';}catch{return true;}}
let soundOn=storedSoundEnabled();

const $=id=>document.getElementById(id);

/* Theme sync — stays in lockstep with Studio & Roulette via oral-studio-theme.
 * Boot only resolves the theme for this tab; it never writes localStorage, so merely
 * opening the projector does not pin Studio/Roulette to the OS-derived theme. Only an
 * explicit toggle stores the user's choice. */
const THEME_KEY='oral-studio-theme';
function storedTheme(){
 try{
  const v=localStorage.getItem(THEME_KEY);
  if(v==='dark'||v==='light')return v;
 }catch{}
 return '';
}
function getTheme(){
 const stored=storedTheme();
 if(stored)return stored;
 return window.matchMedia?.('(prefers-color-scheme: dark)').matches?'dark':'light';
}
function paintTheme(t=getTheme()){
 const dark=t==='dark';
 const b=$('proj-theme');
 if(!b)return;
 b.setAttribute('aria-pressed',String(dark));
 b.textContent=dark?'Giao diện: Tối':'Giao diện: Sáng';
 b.title=dark?'Chuyển sang giao diện sáng':'Chuyển sang giao diện tối';
}
function applyTheme(t,persist=false){
 const next=t==='dark'?'dark':'light';
 document.documentElement.dataset.theme=next;
 if(persist)try{localStorage.setItem(THEME_KEY,next);}catch{}
 paintTheme(next);
}
function toggleTheme(){applyTheme(getTheme()==='dark'?'light':'dark',true);}
applyTheme(getTheme(),false);
// With no stored choice, keep following the OS colour scheme while the projector is open.
const themeQuery=window.matchMedia?.('(prefers-color-scheme: dark)');
if(themeQuery?.addEventListener){
 themeQuery.addEventListener('change',()=>{if(!storedTheme())applyTheme(getTheme(),false);});
}

/* Automatic reading. Off by default; persisted so the choice survives a projector reload. */
const AUTO_READ_KEY='oral-studio-autoread';
let autoReadTimer=0;
let autoRead=(()=>{try{const v=localStorage.getItem(AUTO_READ_KEY);return v==='yes';}catch{return false;}})();
function paintAutoRead(){
 const b=$('autoread');
 if(!b)return;
 b.setAttribute('aria-pressed',String(autoRead));
 b.textContent=autoRead?'Tự động đọc: BẬT':'Tự động đọc: TẮT';
 b.classList.toggle('is-off',!autoRead);
 b.title=autoRead?'Tự động đọc câu hỏi khi xuất hiện':'Không tự đọc. Bấm để bật lại.';
}
function toggleAutoRead(){
 autoRead=!autoRead;
 try{localStorage.setItem(AUTO_READ_KEY,autoRead?'yes':'no');}catch{}
 if(!autoRead)stopAllSpeech();
 paintAutoRead();
}
/** Stop anything currently being spoken (proxy audio and browser voice). */
function stopAllSpeech(){
 if(autoReadTimer){clearTimeout(autoReadTimer);autoReadTimer=0;}
 try{window.speechSynthesis?.cancel();}catch{}
 for(const a of document.querySelectorAll('audio')){try{a.pause();}catch{}}
}

const h=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clean=v=>typeof v==='string'&&v.trim()?v.trim():'';
const evidenceCell=v=>v===null?'<code class="sql-null">NULL</code>':h(v);

/* ---------- sound & procedural audio engine ---------- */
let audioCtx=null;
let masterComp=null;
let masterGain=null;
let audioUnlocked=false;

function unlockAudio(){
 audioUnlocked=true;
 const ac=ctx();
 if(ac&&ac.state==='suspended')ac.resume().catch(()=>{});
}

function ctx(){
 if(!audioUnlocked)return null;
 if(audioCtx)return audioCtx;
 try{
  audioCtx=new (window.AudioContext||window.webkitAudioContext)();
  ensureAudioGraph(audioCtx);
 }catch{audioCtx=null;}
 return audioCtx;
}

function ensureAudioGraph(ac){
 if(masterComp||!ac)return;
 try{
  masterGain=ac.createGain();
  masterGain.gain.setValueAtTime(soundOn?1.0:0.0,ac.currentTime);

  masterComp=ac.createDynamicsCompressor();
  masterComp.threshold.setValueAtTime(-10,ac.currentTime);
  masterComp.knee.setValueAtTime(12,ac.currentTime);
  masterComp.ratio.setValueAtTime(5,ac.currentTime);
  masterComp.attack.setValueAtTime(0.003,ac.currentTime);
  masterComp.release.setValueAtTime(0.12,ac.currentTime);

  masterGain.connect(masterComp);
  masterComp.connect(ac.destination);
 }catch{}
}

window.addEventListener('pointerdown',unlockAudio,{passive:true});
document.addEventListener('click',e=>{
 const b=e.target.closest('#sound-unlock');
 if(b){audioUnlocked=true;if(!soundOn)setSoundEnabled(true);const ac=ctx();if(ac&&ac.state==='suspended')ac.resume().catch(()=>{});b.remove();}
});

function tone({freq=440,to=null,dur=.12,type='sine',gain=.12,at=0}){
 if(!soundOn||!audioUnlocked)return;
 const ac=ctx();if(!ac)return;
 if(ac.state==='suspended')ac.resume().catch(()=>{});
 const t0=ac.currentTime+at;
 const osc=ac.createOscillator(),g=ac.createGain();
 osc.type=type;
 osc.frequency.setValueAtTime(freq,t0);
 if(to)osc.frequency.exponentialRampToValueAtTime(Math.max(1,to),t0+dur);
 g.gain.setValueAtTime(0.0001,t0);
 g.gain.exponentialRampToValueAtTime(gain,t0+0.012);
 g.gain.exponentialRampToValueAtTime(0.0001,t0+dur);
 osc.connect(g).connect(ac.destination);
 osc.start(t0);osc.stop(t0+dur+0.02);
}

// Paul Kellet 7-pole pink noise generator
let cachedPinkNoiseBuffer=null;
function getPinkNoiseBuffer(ac){
 if(cachedPinkNoiseBuffer&&cachedPinkNoiseBuffer.sampleRate===ac.sampleRate)return cachedPinkNoiseBuffer;
 const len=Math.floor(ac.sampleRate*2.0);
 const buf=ac.createBuffer(1,len,ac.sampleRate);
 const out=buf.getChannelData(0);
 let b0=0,b1=0,b2=0,b3=0,b4=0,b5=0,b6=0;
 for(let i=0;i<len;i++){
  const white=Math.random()*2-1;
  b0=0.99886*b0+white*0.0555179;
  b1=0.99332*b1+white*0.0750759;
  b2=0.96900*b2+white*0.1538520;
  b3=0.86650*b3+white*0.3104856;
  b4=0.55000*b4+white*0.5329522;
  b5=-0.7616*b5-white*0.0168980;
  out[i]=(b0+b1+b2+b3+b4+b5+b6+white*0.5362)*0.11;
  b6=white*0.115926;
 }
 cachedPinkNoiseBuffer=buf;
 return cachedPinkNoiseBuffer;
}

function playPegTick(speedFactor=1){
 if(!soundOn)return;
 const ac=ctx();if(!ac)return;
 if(ac.state==='suspended')ac.resume().catch(()=>{});
 ensureAudioGraph(ac);
 const dest=masterGain||ac.destination;
 const t0=ac.currentTime;

 const src=ac.createBufferSource();
 src.buffer=getPinkNoiseBuffer(ac);
 const bp=ac.createBiquadFilter();
 bp.type='bandpass';
 bp.frequency.setValueAtTime(2800+Math.min(600,speedFactor*120),t0);
 bp.Q.setValueAtTime(4.0,t0);
 const gNoise=ac.createGain();
 gNoise.gain.setValueAtTime(0.042*Math.min(1.3,0.75+speedFactor*0.25),t0);
 gNoise.gain.exponentialRampToValueAtTime(0.0001,t0+0.012);
 src.connect(bp).connect(gNoise).connect(dest);
 src.start(t0);src.stop(t0+0.015);

 const osc=ac.createOscillator();
 const gOsc=ac.createGain();
 osc.type='triangle';
 const baseFreq=950+Math.min(300,speedFactor*70);
 osc.frequency.setValueAtTime(baseFreq,t0);
 osc.frequency.exponentialRampToValueAtTime(280,t0+0.025);
 gOsc.gain.setValueAtTime(0.035*Math.min(1.3,0.8+speedFactor*0.2),t0);
 gOsc.gain.exponentialRampToValueAtTime(0.0001,t0+0.028);
 osc.connect(gOsc).connect(dest);
 osc.start(t0);osc.stop(t0+0.032);
}

let ballTrackSrc=null,ballTrackFilter=null,ballTrackGain=null;
function startBallTrackNoise(speed=1){
 if(!soundOn)return;
 const ac=ctx();if(!ac)return;
 if(ac.state==='suspended')ac.resume().catch(()=>{});
 ensureAudioGraph(ac);
 const dest=masterGain||ac.destination;
 if(ballTrackSrc)stopBallTrackNoise();

 const src=ac.createBufferSource();
 src.buffer=getPinkNoiseBuffer(ac);
 src.loop=true;
 const filter=ac.createBiquadFilter();
 filter.type='lowpass';
 filter.frequency.setValueAtTime(220+speed*380,ac.currentTime);
 const gain=ac.createGain();
 gain.gain.setValueAtTime(0.0001,ac.currentTime);
 gain.gain.linearRampToValueAtTime(Math.min(0.065,0.015+speed*0.035),ac.currentTime+0.12);

 src.connect(filter).connect(gain).connect(dest);
 src.start();
 ballTrackSrc=src;ballTrackFilter=filter;ballTrackGain=gain;
}

function updateBallTrackNoise(speed){
 if(!ballTrackFilter||!ballTrackGain||!audioCtx)return;
 const t=audioCtx.currentTime;
 ballTrackFilter.frequency.setTargetAtTime(200+speed*400,t,0.06);
 ballTrackGain.gain.setTargetAtTime(Math.min(0.065,0.012+speed*0.038),t,0.06);
}

function stopBallTrackNoise(){
 if(!ballTrackSrc||!audioCtx)return;
 const s=ballTrackSrc,g=ballTrackGain;
 ballTrackSrc=null;ballTrackFilter=null;ballTrackGain=null;
 try{
  g.gain.linearRampToValueAtTime(0.0001,audioCtx.currentTime+0.15);
  setTimeout(()=>{try{s.stop();s.disconnect();}catch{}},160);
 }catch{try{s.stop();}catch{}}
}

function playUnsealFlap(){
 if(!soundOn)return;
 const ac=ctx();if(!ac)return;
 if(ac.state==='suspended')ac.resume().catch(()=>{});
 ensureAudioGraph(ac);
 const dest=masterGain||ac.destination;
 const t0=ac.currentTime;

 const src=ac.createBufferSource();
 src.buffer=getPinkNoiseBuffer(ac);
 const bp=ac.createBiquadFilter();
 bp.type='bandpass';
 bp.Q.setValueAtTime(2.2,t0);
 bp.frequency.setValueAtTime(550,t0);
 bp.frequency.exponentialRampToValueAtTime(2300,t0+0.16);
 bp.frequency.exponentialRampToValueAtTime(900,t0+0.38);

 const g=ac.createGain();
 g.gain.setValueAtTime(0.0001,t0);
 g.gain.linearRampToValueAtTime(0.075,t0+0.035);
 g.gain.exponentialRampToValueAtTime(0.085,t0+0.16);
 g.gain.exponentialRampToValueAtTime(0.0001,t0+0.38);

 src.connect(bp).connect(g).connect(dest);
 src.start(t0);src.stop(t0+0.40);
}

function playWaxCrack(){
 if(!soundOn)return;
 const ac=ctx();if(!ac)return;
 if(ac.state==='suspended')ac.resume().catch(()=>{});
 ensureAudioGraph(ac);
 const dest=masterGain||ac.destination;
 const t0=ac.currentTime;

 const src1=ac.createBufferSource();
 src1.buffer=getPinkNoiseBuffer(ac);
 const bp1=ac.createBiquadFilter();
 bp1.type='bandpass';
 bp1.frequency.setValueAtTime(3600,t0);
 bp1.Q.setValueAtTime(7.0,t0);
 const g1=ac.createGain();
 g1.gain.setValueAtTime(0.09,t0);
 g1.gain.exponentialRampToValueAtTime(0.0001,t0+0.028);
 src1.connect(bp1).connect(g1).connect(dest);
 src1.start(t0);src1.stop(t0+0.032);

 const osc=ac.createOscillator();
 const gOsc=ac.createGain();
 osc.type='sine';
 osc.frequency.setValueAtTime(320,t0);
 osc.frequency.exponentialRampToValueAtTime(75,t0+0.045);
 gOsc.gain.setValueAtTime(0.065,t0);
 gOsc.gain.exponentialRampToValueAtTime(0.0001,t0+0.048);
 osc.connect(gOsc).connect(dest);
 osc.start(t0);osc.stop(t0+0.052);

 [0.016,0.032].forEach((offset,idx)=>{
  const clk=ac.createOscillator();
  const gClk=ac.createGain();
  clk.type='triangle';
  clk.frequency.setValueAtTime(4400-idx*800,t0+offset);
  gClk.gain.setValueAtTime(0.025/(idx+1),t0+offset);
  gClk.gain.exponentialRampToValueAtTime(0.0001,t0+offset+0.012);
  clk.connect(gClk).connect(dest);
  clk.start(t0+offset);clk.stop(t0+offset+0.015);
 });
}

function playBrassVoice(ac,freq,at,dur,gainVal){
 const dest=masterGain||ac.destination;
 const oscSaw=ac.createOscillator();
 const oscTri=ac.createOscillator();
 oscSaw.type='sawtooth';
 oscTri.type='triangle';
 oscSaw.frequency.setValueAtTime(freq,at);
 oscTri.frequency.setValueAtTime(freq,at);
 oscSaw.detune.setValueAtTime(3.5,at);
 oscTri.detune.setValueAtTime(-3.5,at);

 const filter=ac.createBiquadFilter();
 filter.type='lowpass';
 filter.frequency.setValueAtTime(800,at);
 filter.frequency.exponentialRampToValueAtTime(3200,at+0.040);
 filter.frequency.exponentialRampToValueAtTime(2200,at+dur);

 const gain=ac.createGain();
 gain.gain.setValueAtTime(0.0001,at);
 gain.gain.linearRampToValueAtTime(gainVal,at+0.035);
 gain.gain.exponentialRampToValueAtTime(gainVal*0.7,at+dur*0.6);
 gain.gain.exponentialRampToValueAtTime(0.0001,at+dur);

 oscSaw.connect(filter);
 oscTri.connect(filter);
 filter.connect(gain);
 gain.connect(dest);

 oscSaw.start(at);oscSaw.stop(at+dur+0.05);
 oscTri.start(at);oscTri.stop(at+dur+0.05);
}

function playFanfare(){
 if(!soundOn)return;
 const ac=ctx();if(!ac)return;
 if(ac.state==='suspended')ac.resume().catch(()=>{});
 ensureAudioGraph(ac);
 const now=ac.currentTime;

 playBrassVoice(ac,261.63,now,0.20,0.05);
 playBrassVoice(ac,392.00,now+0.075,0.20,0.055);
 playBrassVoice(ac,523.25,now+0.150,0.22,0.06);
 playBrassVoice(ac,659.25,now+0.225,0.24,0.065);

 const tFinal=now+0.32;
 [261.63,392.00,523.25,659.25,783.99,1046.50].forEach((f,i)=>{
  playBrassVoice(ac,f,tFinal,0.75,0.038-i*0.002);
 });
 playBrassVoice(ac,1567.98,tFinal+0.02,0.85,0.022);
}

// A short mechanical tick for each reel step.
function tick(){tone({freq:1250,to:900,dur:.035,type:'square',gain:.035});}
// Rising arpeggio when the question lands.
function fanfare(){
 [523.25,659.25,783.99,1046.5].forEach((f,i)=>tone({freq:f,dur:.22,type:'triangle',gain:.10,at:i*0.075}));
 playFanfare();
}
// Three descending chimes when time runs out.
function timeUp(){
 [880,660,440].forEach((f,i)=>tone({freq:f,dur:.3,type:'sine',gain:.13,at:i*0.22}));
}

/* ---------- speech ---------- */
// The projector reads the question itself so the candidate hears it on the big
// screen. Vietnamese is read first, then English, matching the on-screen order.
// Speech uses the browser voice only: no shared token, no server proxy call.
function pickBrowserVoice(lang){
 try{
  const target=lang==='vi'?'vi':'en';
  const voices=window.speechSynthesis?.getVoices?.()||[];
  return voices.find(v=>String(v.lang||'').toLowerCase().startsWith(target))||null;
 }catch{return null;}
}
let speechQueue=Promise.resolve();
function speak(text,lang){
 const input=clean(text);
 if(!input)return Promise.resolve();
 const run=async()=>{
  if(!autoRead)return;
  if(!autoRead||!('speechSynthesis' in window)||!('SpeechSynthesisUtterance' in window))return;
  await new Promise(resolve=>{
   let settled=false;
   const finish=()=>{if(settled)return;settled=true;clearTimeout(guard);resolve();};
   const guard=setTimeout(finish,15000);
   try{
    const u=new SpeechSynthesisUtterance(input);
    u.lang=lang==='vi'?'vi-VN':'en-US';
    u.rate=.95;
    const voice=pickBrowserVoice(lang);
    if(voice)u.voice=voice;
    u.onend=finish;u.onerror=finish;
    window.speechSynthesis.cancel();
    if(window.speechSynthesis.paused)window.speechSynthesis.resume();
    window.speechSynthesis.speak(u);
   }catch{finish();}
  });
 };
 // Chain so the two languages never overlap.
 speechQueue=speechQueue.then(run).catch(()=>{});
 return speechQueue;
}

function speakQuestion(p){
 const qid=p.question_id||'';
 if(qid&&spokenFor===qid)return;   // already read this question
 spokenFor=qid;
 if(autoReadTimer){clearTimeout(autoReadTimer);autoReadTimer=0;}
 // Automatic reading can be switched off from the toolbar. With it off the question
 // still appears on screen; the instructor can read it out or press the button.
 if(!autoRead)return;
 const vi=clean(p.prompt_vi),en='';
 const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false;
 const delay=(unsealBusy&&!reduced)?1850:0;
 autoReadTimer=setTimeout(()=>{
  autoReadTimer=0;
  if(!autoRead||spokenFor!==qid)return;
  if(vi)speak(vi,'vi').then(()=>en?speak(en,'en'):null);
  else if(en)speak(en,'en');
 },delay);
}

/* ---------- rendering ---------- */
function pair(en,vi,cls=''){
 if(!clean(vi))return `<div class="${cls}" lang="vi">${h(en)}</div>`;
 if(!clean(en))return `<div class="${cls}" lang="vi">${h(vi)}</div>`;
  return `<div class="bi ${cls}"><div class="bi-vi" lang="vi">${h(vi)}</div><div class="bi-en proj-lang-hidden" lang="en">${h(en)}</div></div>`;
}

function renderWaiting(p){
 if(!token)return `<div class="proj-idle proj-preview-lobby">
  <span class="m-chapter">00 // MÀN CHIẾU THỬ</span>
  <span class="proj-preview-kicker">ORAL EXAM STUDIO · MÀN CHIẾU THỬ</span>
  <h2 class="m-prompt">Đang xem thử màn chiếu</h2>
  <p class="proj-caption">Rút thử một câu để xem bố cục trình chiếu.</p>
  <button type="button" class="proj-preview-cta m-cta" data-projector-preview>Rút câu mẫu →</button>
  <p class="proj-preview-note">Câu mẫu, không phải đề thi thật. Mở màn chiếu từ tab Quay câu hỏi để nhận câu thi.</p>
 </div>`;
 return `<div class="proj-idle">
  <span class="m-chapter">00 // MÀN CHIẾU</span>
  <h2 class="m-prompt">${p.type==='rolling'?'Đang rút câu…':'Sẵn sàng'}</h2>
  <p class="proj-caption">${p.type==='rolling'?'Câu hỏi hiện ngay sau đây.':'Chờ giảng viên rút câu.'}</p>
  <button type="button" class="proj-sound-unlock m-cta" id="sound-unlock">Bật âm thanh</button>
 </div>`;
}

function renderRolling(p={}){
  /* <div class="proj-reel"></div> */
 return `<div class="proj-roll">
  ${c9BuildScreen(p)}
 </div>`;
}

function renderVietnameseSourceQuestion(p){
 const prompt=p.prompt_vi||p.task_vi||p.prompt_en||p.task_en||p.prompt||'';
 const promptHTML=h(prompt).replace(/`([^`]+)`/g,'<code>$1</code>');
 const lesson=p.integrated?`TÍCH HỢP · BÀI ${(p.lecture_ids||[]).join(', ')}`:`BÀI ${String((p.lecture_ids||[])[0]||1).padStart(2,'0')}`;
 const rawTables=Array.isArray(p.tables)&&p.tables.length?p.tables:(p.table?[p.table]:[]);
 const tables=rawTables.map(t=>t.kind==='schema'
  ?`<section class="proj-vn-fact proj-vn-schema"><h3>${h(t.caption_vi||('Lược đồ '+t.name))}</h3><span class="proj-vn-fact-label">CÁC CỘT</span><div class="proj-vn-columns">${(t.headers||[]).map(column=>`<code>${h(column)}</code>`).join('')}</div>${t.note_vi?`<p class="proj-vn-note">${h(t.note_vi)}</p>`:''}<p class="proj-vn-empty">Nguồn chỉ có lược đồ, không có dòng dữ liệu mẫu.</p></section>`
  :`<section class="proj-vn-fact"><h3>${h(t.caption_vi||t.name||'Bảng dữ kiện')}</h3><div class="proj-tablewrap"><table><thead><tr>${(t.headers||[]).map(x=>`<th scope="col">${h(x)}</th>`).join('')}</tr></thead><tbody>${(t.rows||[]).map(r=>`<tr>${r.map(x=>`<td>${evidenceCell(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></section>`).join('');
 const ctxText=clean(p.context_vi)||clean(p.case_intro_vi)||clean(p.context)||clean(p.case_intro_en);
 const context=ctxText?`<section class="proj-vn-fact"><h3>Tình huống</h3><p>${h(ctxText)}</p></section>`:'';
 const sqlTitle=p.question_form==='Tìm và sửa lỗi SQL'?'SQL cần sửa':'Câu lệnh SQL';
 const sql=clean(p.sql)?`<section class="proj-vn-fact proj-vn-sql"><h3>${sqlTitle}</h3><pre class="proj-sql">${h(p.sql)}</pre></section>`:'';
 const diagram=p.diagram?.nodes?.length?`<section class="proj-vn-fact"><h3>Sơ đồ</h3><div class="proj-diagram">${p.diagram.nodes.map((n,i)=>(i?'<span aria-hidden="true">→</span>':'')+`<span class="node">${h(n)}</span>`).join('')}</div></section>`:'';
 const glossary=(p.glossary||[]).length?`<details class="proj-vn-glossary"><summary>Chú giải · ${p.glossary.length} mục</summary><div>${p.glossary.map(g=>`<p><code>${h(g.field)}</code> ${h(g.vi||g.en||'')}</p>`).join('')}</div></details>`:'';
 const hasSupport=tables||context||sql||diagram||glossary;
 const instructions=clean(p.instructions_vi)||clean(p.response_instructions_vi)||clean(p.instructions)||'';
 return `<div class="proj-question proj-vn-question${hasSupport?' has-support':''}"><div class="proj-vn-meta"><span>${h(lesson)}</span>${p.question_group==='A'||p.question_group==='B'?`<span>NHÓM ${h(p.question_group)}</span>`:''}${p.difficulty_label?`<span>${h(p.difficulty_label)}</span>`:''}${p.question_form?`<span>${h(p.question_form)}</span>`:''}</div><section class="proj-vn-focus"><span class="proj-section-label">CÂU HỎI</span><h2 lang="vi">${promptHTML}</h2>${p.topic_vi?`<small>${h(p.topic_vi)}</small>`:''}${instructions?`<div class="proj-vn-answer-hint"><span>CÁCH TRẢ LỜI</span><p>${h(instructions)}</p></div>`:''}</section>${hasSupport?`<section class="proj-vn-support"><h3>Dữ kiện hỗ trợ</h3>${context}${tables?`<div class="proj-vn-tables">${tables}</div>`:''}${sql}${diagram}${glossary}</section>`:''}</div>`;
}

function renderStructuredQuestion(p){
 const slot=p.slot||1,total=p.total_slots||2;
 const fallback=p.tables?.length===1&&p.tables[0]?.name==='GivenFacts';
  const intro=fallback||!clean(p.case_intro_vi)?'':`<div class="proj-premise"><strong class="proj-section-label">TÌNH HUỐNG</strong>${pair(p.case_intro_en,p.case_intro_vi)}</div>`;
  const tables=(p.tables||[]).map(t=>`<div class="proj-v4-data proj-data"><strong class="proj-section-label proj-data-label">${h(t.caption_vi||t.name)}</strong><p lang="en" class="proj-lang-hidden">${h(t.caption_en||'Given data')}</p>
 <div class="proj-tablewrap"><table><thead><tr>${t.headers.map(x=>`<th scope="col">${h(x)}</th>`).join('')}</tr></thead>
 <tbody>${t.rows.map(r=>`<tr>${r.map(x=>`<td>${evidenceCell(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
 ${t.note_vi?`<p class="proj-v4-note"><span lang="vi">${h(t.note_vi)}</span></p>`:''}</div>`).join('');
  const sql=clean(p.sql)?`<section class="proj-v4-sql"><strong class="proj-section-label">SQL ĐƯỢC CUNG CẤP</strong><pre class="proj-sql">${h(p.sql)}</pre></section>`:'';
  const glossary=(p.glossary||[]).length?`<section class="proj-v4-terms"><strong class="proj-section-label">CHÚ GIẢI KÝ HIỆU</strong><div class="proj-v4-glossary">${p.glossary.map(g=>`<div class="proj-v4-term"><code>${h(g.field)}</code><span lang="vi">${h(g.vi)}</span></div>`).join('')}</div></section>`:'';
  const task=`<div class="proj-v4-task proj-task"><strong class="proj-section-label proj-task-label">CÂU HỎI</strong>${pair(p.task_en,p.task_vi)}</div>`;
  return `<div class="proj-question proj-v4-question"><div class="proj-v4-title"><h3 lang="vi">${h(p.title_vi||p.title_en)}</h3><p lang="en" class="proj-lang-hidden">${h(p.title_en)}</p></div>${intro}${tables}${sql}${glossary}${task}</div>`;
}
function renderQuestion(p){
 if(p?.title_vi&&Array.isArray(p.tables)&&p.tables.length&&p?.source_bank!=='HSB3102E_500_VI'&&p?.source_bank!=='HSB3102E_800_VI')return renderStructuredQuestion(p);
 return renderVietnameseSourceQuestion(p||{});
}

function paint(html){
 const screen=$('screen');
 if(!screen)return;
 screen.innerHTML=html;
}

/* ---------- timer ---------- */
function timerSeconds(p){
 const t=p.time;
 if(!t)return 0;
 return t.end_at===null?t.remaining:Math.max(0,Math.ceil((t.end_at-Date.now())/1000));
}
function paintTimer(){
 if(timerRaf)cancelAnimationFrame(timerRaf);
 const el=$('timer');
 const cardTimer=$('proj-card-timer');
 const running=payload.type==='question'&&!payload.paused&&phase==='question'&&payload.time;
 if(!running){
  if(el){el.textContent='';el.classList.remove('is-low','is-out');}
  if(cardTimer){cardTimer.innerHTML='Còn <strong>--:--</strong>';cardTimer.classList.remove('is-low','is-out');}
  return;
 }
 const step=()=>{
  const n=timerSeconds(payload);
  const timeStr=`${String(Math.floor(n/60)).padStart(2,'0')}:${String(n%60).padStart(2,'0')}`;
  if(el){
   el.textContent=timeStr;
   el.classList.toggle('is-low',n<=10&&n>0);
   el.classList.toggle('is-out',n===0);
  }
  if(cardTimer){
   cardTimer.innerHTML=`Còn <strong>${timeStr}</strong>`;
   cardTimer.classList.toggle('is-low',n<=10&&n>0);
   cardTimer.classList.toggle('is-out',n===0);
  }
  if(n===0){
   if(!timeUpAnnounced){timeUpAnnounced=true;timeUp();}
   return;
  }
  timerRaf=requestAnimationFrame(step);
 };
 step();
}

/* ---------- roulette ---------- */
const REEL_POOL=['01','02','03','04','05','06','07','08','A','B','?','◆','✦','§'];
function runRoulette(){
 const reels=[...document.querySelectorAll('.proj-reel')];
 if(!reels.length)return;
 const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false;
 if(reduced)return;   // the still frame is enough when motion is reduced
 const started=performance.now();
 const duration=1400;
 let lastTick=0;
 const frame=now=>{
  const t=Math.min(1,(now-started)/duration);
  // Ease-out: fast at first, slowing to a stop.
  const eased=1-Math.pow(1-t,3);
  reels.forEach((r,i)=>{
   const speed=(1-eased)*28+1;
   if(now-lastTick>1000/speed){
    r.querySelector('span').textContent=REEL_POOL[Math.floor(Math.random()*REEL_POOL.length)];
   }
  });
  if(now-lastTick>1000/((1-eased)*28+1)){lastTick=now;tick();}
  if(t<1)requestAnimationFrame(frame);
  else{reels.forEach(r=>r.classList.add('is-settled'));fanfare();}
 };
 requestAnimationFrame(frame);
}

/* ---------- Full casino roulette on the projector screen ---------- */
/* Runs entirely in this tab; no question text or answers are needed here.
   Physics: spin-up ramp (slow→fast) → cruise → brake with overshoot on reel 3.
   Receives values[] from the instructor via BroadcastChannel rolling DTO. */
const C9={CELLS:5,CENTER:2,DUR:[620,1060,1580],BRAKE:340,SPEED:[14,18,22]};
const c9EaseOut=x=>1-Math.pow(1-x,3);
const c9Smooth=x=>x*x*(3-2*x);
const c9pad=n=>String(n).padStart(2,'0');
let c9Active=false,c9SkipFlag=false,c9ValuesResolve=null,c9SkipBroadcast=false;
let lastRevealedQid='';
let revealResetTimer=0;
let pendingCelebrate=false;
let hasRenderedOnce=false;

/* Short reel label: the first meaningful segment ("NOT EXISTS · …" -> "NOT EXISTS"),
 * trimmed on a word boundary so a spinning reel never shows a mid-word cut. The full
 * topic stays visible on the question card. */
function shortTopicLabel(raw,fallback='CHỦ ĐỀ'){
 const s=clean(raw).replace(/\s+/g,' ');
 if(!s)return fallback;
 const first=(s.split(/\s*[·•|]\s*/)[0]||'').trim();
 const pick=first.length>=2?first:s;
 if(pick.length<=18)return pick;
 const cut=pick.slice(0,18);
 const lastSpace=cut.lastIndexOf(' ');
 return (lastSpace>6?cut.slice(0,lastSpace):cut).trim()||fallback;
}
function buildDrawValues(dto={}){
 const lecId=Array.isArray(dto.lecture_ids)&&dto.lecture_ids.length?dto.lecture_ids[0]:(dto.lecture||1);
 const topic=dto.topic_vi?shortTopicLabel(dto.topic_vi):(PROJ_SCENES[(Number(lecId)-1)%PROJ_SCENES.length]||'CHỦ ĐỀ');
 const qid=clean(dto.question_id||dto.id)||'01';
 return [c9pad(lecId),topic,qid];
}

/* ---------- CSP-safe Colorful Aura & Sparkle Pulse (theme-aware) ---------- */
const projCelebrate=(()=>{
 let canvas=null,cctx=null,rings=[],ticks=[],rafId=0,lastTs=0;

 function ensureCanvas(){
  if(canvas&&canvas.isConnected)return true;
  canvas=document.createElement('canvas');
  canvas.className='proj-fx-canvas';
  canvas.setAttribute('aria-hidden','true');
  document.body.appendChild(canvas);
  cctx=canvas.getContext('2d');
  resize();
  window.addEventListener('resize',resize,{passive:true});
  return Boolean(cctx);
 }
 function resize(){
  if(!canvas||!cctx)return;
  const dpr=Math.min(2,window.devicePixelRatio||1);
  const w=window.innerWidth||1280;
  const h=window.innerHeight||720;
  canvas.width=Math.round(w*dpr);
  canvas.height=Math.round(h*dpr);
  cctx.setTransform(dpr,0,0,dpr,0,0);
 }
 function palette(){
  const dark=document.documentElement.dataset.theme==='dark'||
   (document.documentElement.dataset.theme!=='light'&&window.matchMedia?.('(prefers-color-scheme: dark)').matches);
  return dark
   ?{colors:['rgba(103,232,249,.9)','rgba(196,181,253,.9)','rgba(251,123,184,.9)','rgba(253,230,138,.95)'],tick:'rgba(253,230,138,.9)'}
   :{colors:['rgba(6,182,212,.7)','rgba(109,40,217,.7)','rgba(219,39,119,.7)','rgba(217,119,6,.75)'],tick:'rgba(217,119,6,.8)'};
 }
 function step(ts){
  const dt=lastTs?Math.min(0.05,(ts-lastTs)/1000):0.016;
  lastTs=ts;
  const w=window.innerWidth||1280;
  const h=window.innerHeight||720;
  if(!cctx){rafId=0;return;}
  cctx.clearRect(0,0,w,h);

  for(let i=rings.length-1;i>=0;i--){
   const rg=rings[i];
   rg.age+=dt;
   const t=rg.age/rg.dur;
   if(t>=1){rings.splice(i,1);continue;}
   const ease=1-Math.pow(1-t,3);
   const rad=rg.r0+(rg.r1-rg.r0)*ease;
   cctx.save();
   cctx.globalAlpha=(1-t)*rg.alpha;
   cctx.strokeStyle=rg.color;
   cctx.lineWidth=rg.width;
   cctx.beginPath();
   cctx.arc(rg.x,rg.y,rad,0,Math.PI*2);
   cctx.stroke();
   cctx.restore();
  }

  for(let i=ticks.length-1;i>=0;i--){
   const tk=ticks[i];
   tk.age+=dt;
   const t=tk.age/tk.dur;
   if(t>=1){ticks.splice(i,1);continue;}
   const ease=1-Math.pow(1-t,3);
   const rStart=tk.r0+(tk.r1-tk.r0)*ease;
   const rEnd=rStart+tk.len*(1-t*0.55);
   cctx.save();
   cctx.globalAlpha=(1-t)*0.7;
   cctx.strokeStyle=tk.color;
   cctx.lineWidth=1.25;
   cctx.lineCap='round';
   cctx.beginPath();
   cctx.moveTo(tk.x+Math.cos(tk.ang)*rStart,tk.y+Math.sin(tk.ang)*rStart);
   cctx.lineTo(tk.x+Math.cos(tk.ang)*rEnd,tk.y+Math.sin(tk.ang)*rEnd);
   cctx.stroke();
   cctx.restore();
  }

  if(rings.length||ticks.length){
   rafId=requestAnimationFrame(step);
  }else{
   rafId=0;
   lastTs=0;
   if(canvas&&canvas.isConnected){canvas.remove();canvas=null;cctx=null;}
  }
 }
 function burst(mode='full'){
  if(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;
  if(!ensureCanvas())return;
  const w=window.innerWidth||1280;
  const h=window.innerHeight||720;
  const pal=palette();
  const cx=w*0.5,cy=h*0.46;
  if(mode==='pop'){
   rings.push({x:cx,y:cy,r0:18,r1:Math.min(w,h)*0.22,age:0,dur:0.46,color:pal.colors[0],width:1.4,alpha:0.85});
  }else{
   rings.push({x:cx,y:cy,r0:24,r1:Math.min(w,h)*0.36,age:0,dur:0.68,color:pal.colors[0],width:1.6,alpha:0.9});
   rings.push({x:cx,y:cy,r0:10,r1:Math.min(w,h)*0.27,age:0,dur:0.56,color:pal.colors[2],width:1.25,alpha:0.75});
   rings.push({x:cx,y:cy,r0:6,r1:Math.min(w,h)*0.18,age:0,dur:0.48,color:pal.colors[3],width:1,alpha:0.7});
   for(let i=0;i<18;i++){
    const ang=(Math.PI*2*i)/18;
    ticks.push({x:cx,y:cy,ang,r0:36,r1:Math.min(w,h)*0.24,len:16,age:0,dur:0.58,color:pal.colors[i%pal.colors.length]});
   }
  }
  if(!rafId){lastTs=0;rafId=requestAnimationFrame(step);}
 }
 return{burst};
})();

function projCanAnimate(){
 return !(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
}
function paintUnderstage(next){
 const deck=document.getElementById('proj-understage');
 if(!deck)return;
 const mapped=next==='question'?'revealed':next==='rolling'?'spinning':next==='paused'?'paused':'waiting';
 if(deck.dataset.phase!==mapped)deck.dataset.phase=mapped;
}
let projConfettiTimer=0;
function projConfettiBit(host,spec){
 const bit=document.createElement('i');
 bit.className=`proj-confetti-bit${spec.star?' is-star':''}${spec.round?' is-round':''}`;
 for(const [key,value] of Object.entries(spec.vars))bit.style.setProperty(key,value);
 host.append(bit);
 return bit;
}
function projConfettiBurst(){
 if(!projCanAnimate())return;
 const host=document.querySelector('.proj-confetti-layer');
 if(!host)return;
 clearTimeout(projConfettiTimer);
 for(let i=0;i<62;i++){
  const star=i%6===0,round=i%5===0;
  let ox,oy,dx,dy;
  if(i<42){
   const left=i%2===0;
   ox=left?2+Math.random()*10:88+Math.random()*10;
   oy=66+Math.random()*20;
   dx=(left?1:-1)*(8+Math.random()*36);
   dy=-(22+Math.random()*44);
  }else{
   ox=18+Math.random()*64;
   oy=36+Math.random()*22;
   dx=(Math.random()-0.5)*44;
   dy=-(12+Math.random()*46);
  }
  projConfettiBit(host,{
   star,round,
   vars:{
    '--ox':`${ox.toFixed(1)}%`,'--oy':`${oy.toFixed(1)}%`,
    '--dx':`${dx.toFixed(1)}vw`,'--dy':`${dy.toFixed(1)}vh`,
    '--rot':`${Math.round((Math.random()-0.5)*900)}deg`,
    '--delay':`${Math.round(Math.random()*260)}ms`,
    '--dur':`${Math.round(1350+Math.random()*850)}ms`,
    '--size':`${(star?13:7+Math.random()*7).toFixed(1)}px`
   }
  });
 }
 projConfettiTimer=setTimeout(()=>{if(host.isConnected)host.innerHTML='';},2900);
}
function projSparkBurst(target){
 if(!projCanAnimate()||!target)return;
 const host=document.querySelector('.proj-confetti-layer');
 if(!host)return;
 const rect=target.getBoundingClientRect();
 const ox=Math.max(4,Math.min(96,((rect.left+rect.width/2)/Math.max(1,window.innerWidth))*100));
 const oy=Math.max(4,Math.min(96,((rect.top+rect.height/2)/Math.max(1,window.innerHeight))*100));
 const bits=[];
 for(let i=0;i<14;i++){
  const ang=(Math.PI*2*i)/14+(Math.random()-0.5)*0.4;
  const dx=Math.cos(ang)*(5+Math.random()*10);
  const dy=Math.sin(ang)*(6+Math.random()*12)-4;
  const bit=projConfettiBit(host,{
   star:i%4===0,round:i%3===0,
   vars:{
    '--ox':`${ox.toFixed(1)}%`,'--oy':`${oy.toFixed(1)}%`,
    '--dx':`${dx.toFixed(1)}vw`,'--dy':`${dy.toFixed(1)}vh`,
    '--rot':`${Math.round((Math.random()-0.5)*540)}deg`,
    '--delay':`${Math.round(Math.random()*90)}ms`,
    '--dur':`${Math.round(700+Math.random()*360)}ms`,
    '--size':`${(6+Math.random()*5).toFixed(1)}px`
   }
  });
  bit.classList.add('proj-spark-bit');
  bits.push(bit);
 }
 setTimeout(()=>{for(const bit of bits){if(bit.isConnected)bit.remove();}},1250);
}

/** Call when the instructor presses "skip" (or when the channel delivers {type:'skip'}). */
function c9Skip(){
 c9SkipFlag=true;
 if(c9ValuesResolve){c9ValuesResolve(buildDrawValues(payload||{}));c9ValuesResolve=null;}
 if(!c9SkipBroadcast){
  c9SkipBroadcast=true;
  channel?.postMessage({type:'skip-ack'});
  sharedChannel?.postMessage({type:'skip-ack'});
 }
}
/** Notify that the instructor committed the pair and values are known. */
function c9Unlock(values){if(c9ValuesResolve){c9ValuesResolve(values);c9ValuesResolve=null;}}

function c9Tone(freq,at,dur,type,gain,glide){
 if(!audioUnlocked)return;
 const ac=ctx();if(!ac)return;
 if(ac.state==='suspended')ac.resume().catch(()=>{});
 const osc=ac.createOscillator(),g=ac.createGain();
 osc.type=type;osc.frequency.setValueAtTime(freq,at);
 if(glide)osc.frequency.exponentialRampToValueAtTime(glide,at+dur);
 g.gain.setValueAtTime(.0001,at);g.gain.exponentialRampToValueAtTime(gain,at+.012);g.gain.exponentialRampToValueAtTime(.0001,at+dur);
 osc.connect(g);g.connect(ac.destination);osc.start(at);osc.stop(at+dur+.03);
}
function c9Sound(type){
 if(!soundOn||!audioUnlocked)return;
 const ac=ctx();if(!ac)return;
 if(ac.state==='suspended')ac.resume().catch(()=>{});
 try{
  const now=ac.currentTime;
  if(type==='tick'){
   c9Tone(320+Math.random()*220,now,.04,'triangle',.036);
  }else if(type==='spinup'){
   c9Tone(190,now,.18,'sawtooth',.034,440);
  }else if(type==='land'){
   c9Tone(240,now,.09,'triangle',.075,150);
   c9Tone(680,now,.12,'sine',.04,440);
  }else if(type==='win'){
   [523.25,659.25,783.99,1046.5].forEach((f,i)=>c9Tone(f,now+i*.075,.3,'sine',.075));
   c9Tone(1567.98,now+.32,.4,'sine',.05);
  }
 }catch{/* Sound is an optional enhancement */}
}

function syncSoundButtons(){
 document.querySelectorAll('.c9-sound').forEach(button=>{
  button.setAttribute('aria-pressed',String(soundOn));
  button.setAttribute('aria-label',soundOn?'Tắt âm thanh rút đề':'Bật âm thanh rút đề');
  button.textContent=soundOn?'♪ ÂM THANH BẬT':'♪ ÂM THANH TẮT';
 });
}
function setSoundEnabled(enabled,preview=false,persist=true){
 soundOn=Boolean(enabled);
 if(persist)try{localStorage.setItem(DRAW_SOUND_KEY,soundOn?'yes':'no');}catch{}
 syncSoundButtons();
 if(audioCtx&&masterGain){
  try{masterGain.gain.setTargetAtTime(soundOn?1:0,audioCtx.currentTime,.025);}catch{}
 }
 if(!soundOn)return;
 audioUnlocked=true;
 const ac=ctx();if(!ac)return;
 if(ac.state==='suspended')ac.resume().then(()=>{if(preview)c9Sound('land');}).catch(()=>{});
 else if(preview)c9Sound('land');
}
document.addEventListener('click',e=>{
 const button=e.target.closest('.c9-sound');
 if(button){setSoundEnabled(!soundOn,!soundOn);}
});
window.addEventListener('storage',e=>{
 if(e.key===DRAW_SOUND_KEY)setSoundEnabled(e.newValue!=='no',false,false);
});

function topicIconSVG(lec){
 const i=Number(lec)||1;
 const svgs=[
  '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2"><ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v6c0 1.66 3.58 3 8 3s8-1.34 8-3V5"/><path d="M4 11v6c0 1.66 3.58 3 8 3s8-1.34 8-3v-6"/></svg>',
  '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>',
  '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="6" height="5" rx="1"/><rect x="15" y="4" width="6" height="5" rx="1"/><rect x="9" y="15" width="6" height="5" rx="1"/><path d="M6 9v3a2 2 0 0 0 2 2h4m0 0h4a2 2 0 0 0 2-2V9M12 14v1"/></svg>',
  '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2"><circle cx="8" cy="15" r="4"/><path d="m11 12 7-7m-3 0 3 3m-2-1 2 2"/></svg>',
  '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 9v12"/></svg>',
  '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2"><path d="M13 2 4 14h7l-2 8 11-12h-7l2-8z"/></svg>',
  '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="5" r="2.5"/><circle cx="6" cy="19" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="m10.5 7-3 9.5m7-9.5 3 9.5"/></svg>',
  '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/><circle cx="12" cy="16" r="1.5"/></svg>'
 ];
 return svgs[(i-1)%8] || svgs[0];
}

/* ---------- Arena Bulbs & Dynamic Lighting Controller ---------- */
const arenaLighting=(()=>{
 const NUM_BULBS=40;
 let marqueeEl=null;
 let bulbs=[];
 let currentState='standby';
 let rafId=0;
 let lastTs=0;
 let headIdx=0;
 let stepAccumulator=0;
 let currentOmega=20.0;
 let strobeStartTime=0;
 let isReduced=false;

 const wrapIdx=i=>((i%NUM_BULBS)+NUM_BULBS)%NUM_BULBS;

 function init(){
  marqueeEl=document.querySelector('.arena-marquee');
  if(!marqueeEl)return;
  bulbs=[...marqueeEl.querySelectorAll('.arena-bulb')];
  isReduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false;
  setState('standby');
 }

 function clearBulbs(){
  bulbs.forEach(b=>{
   b.classList.remove('is-lit','is-dim','is-strobe');
   b.style.opacity='';
  });
 }

 function setState(nextState){
  if(!marqueeEl)init();
  if(!marqueeEl||bulbs.length===0)return;
  const validStates=['standby','locking','spinning','brake','revealed'];
  if(!validStates.includes(nextState))return;

  currentState=nextState;
  marqueeEl.dataset.lightingState=nextState;
  clearBulbs();

  if(isReduced){
   bulbs.forEach(b=>b.classList.add('is-lit'));
   return;
  }

  if(rafId)cancelAnimationFrame(rafId);
  lastTs=performance.now();
  headIdx=0;
  stepAccumulator=0;

  if(nextState==='revealed'){
   strobeStartTime=performance.now();
  }

  if(nextState!=='standby'){
   rafId=requestAnimationFrame(loop);
  }
 }

 function updateWheelSpeed(omega){
  currentOmega=Math.max(0,omega);
 }

 function loop(ts){
  if(isReduced)return;
  const dt=Math.min(64,ts-lastTs);
  lastTs=ts;

  if(currentState==='spinning'||currentState==='brake'){
   const interval=currentOmega<=0.001?1000:Math.max(25,1000/(currentOmega*NUM_BULBS));
   stepAccumulator+=dt;
   if(stepAccumulator>=interval){
    stepAccumulator=0;
    headIdx=wrapIdx(headIdx+1);
    renderRotationalChase(headIdx);
   }
  }else if(currentState==='locking'){
   stepAccumulator+=dt;
   const stepDuration=45;
   const totalSteps=20;
   const currentStep=Math.floor((ts%(totalSteps*stepDuration*1.5))/stepDuration);

   clearBulbs();
   if(currentStep<totalSteps){
    const leftIdx=wrapIdx(6-currentStep);
    const rightIdx=wrapIdx(7+currentStep);
    bulbs[leftIdx]?.classList.add('is-lit');
    bulbs[rightIdx]?.classList.add('is-lit');
   }
  }else if(currentState==='revealed'){
   const elapsed=ts-strobeStartTime;
   const strobeSequence=[
    {t0:0,t1:80,lit:true},
    {t0:80,t1:140,lit:false},
    {t0:140,t1:220,lit:true},
    {t0:220,t1:280,lit:false},
    {t0:280,t1:360,lit:true},
    {t0:360,t1:420,lit:false}
   ];

   const currentPulse=strobeSequence.find(s=>elapsed>=s.t0&&elapsed<s.t1);
   if(currentPulse){
    bulbs.forEach(b=>{
     b.classList.toggle('is-strobe',currentPulse.lit);
     b.classList.remove('is-lit');
    });
   }else{
    const waveStep=Math.floor((elapsed-420)/180)%2;
    bulbs.forEach((b,i)=>{
     b.classList.remove('is-strobe');
     b.classList.toggle('is-lit',(i%2)===waveStep);
     b.classList.toggle('is-dim',(i%2)!==waveStep);
    });
    if(elapsed>3500){
     setState('standby');
     return;
    }
   }
  }

  if(currentState!=='standby'){
   rafId=requestAnimationFrame(loop);
  }
 }

 function renderRotationalChase(head){
  bulbs.forEach((b,i)=>{
   const dist=wrapIdx(head-i);
   b.classList.remove('is-lit','is-dim','is-strobe');
   if(dist===0){
    b.classList.add('is-lit');
   }else if(dist<=3){
    b.classList.add('is-dim');
   }
  });
 }

 return{
  init,
  setState,
  updateWheelSpeed,
  getState:()=>currentState
 };
})();

/* ---------- Wheel Visual Physics Engine ---------- */
class WheelPhysicsEngine{
 constructor({onTick,onLand}={}){
  this.onTick=onTick;
  this.onLand=onLand;
  this.reset();
 }

 reset(){
  this.theta=0;
  this.omega=1.2;
  this.theta0=0;
  this.targetTheta=null;
  this.phase='idle';
  this.t0=0;
  this.T=3.6;
  this.gamma=0.65;
  this.beta=0;
  this.omega0=0;
  this.lastStep=0;

  this.pointerPhi=0;
  this.lastPegContact=-1;
  this.pointerReleaseTime=-10;
  this.pointerMaxDeflection=0.26;

  this.ballR=224;
  this.ballTheta=0;
  this.ballOmega=-2.0;
  this.ballDropped=false;
  this.targetSector=0;
 }

 commitTarget(lectureNumber,studentId=''){
  const L=Math.max(1,Math.min(8,Number(lectureNumber)||1));
  this.targetSector=L-1;
  const sectorAngle=(2*Math.PI)/8;
  const localCenter=this.targetSector*sectorAngle+sectorAngle/2;

  const baseTarget=-Math.PI/2-localCenter;
  const sidStr=String(studentId||'');
  const sidCode=sidStr.charCodeAt(0)||42;
  const jitter=(((sidCode*17+L*31)%100)/100-0.5)*0.35*(sectorAngle/2);
  const finalTarget=baseTarget+jitter;

  const currentNorm=((this.theta%(2*Math.PI))+2*Math.PI)%(2*Math.PI);
  const targetNorm=((finalTarget%(2*Math.PI))+2*Math.PI)%(2*Math.PI);
  let delta=targetNorm-currentNorm;
  if(delta<=0)delta+=2*Math.PI;

  const totalDelta=5*2*Math.PI+delta;
  this.T=3.6;
  this.gamma=0.65;

  const expGT=Math.exp(-this.gamma*this.T);
  const K=(1/this.gamma)-(this.T*expGT)/(1-expGT);
  this.omega0=totalDelta/K;
  this.beta=(this.gamma*this.omega0*expGT)/(1-expGT);

  this.theta0=this.theta;
  this.omega=this.omega0;
  this.ballOmega=-1.55*this.omega0;
  this.ballR=224;
  this.ballDropped=false;
  this.phase='spin';
  this.t0=performance.now();
 }

 step(now){
  if(this.phase==='idle'){
   const dt=this.lastStep?Math.min(0.064,(now-this.lastStep)/1000):0.016;
   this.lastStep=now;
   this.theta+=this.omega*dt;
   this.ballTheta-=1.8*dt;
   this.updatePointer(this.theta,this.omega,now);
   return;
  }

  if(this.phase==='spin'){
   const t=Math.max(0,(now-this.t0)/1000);
   if(t>=this.T){
    this.phase='settled';
    this.omega=0;
    this.pointerPhi=0;
    this.ballOmega=0;
    this.ballR=146;
    if(this.onLand)this.onLand();
    return;
   }

   const expTerm=Math.exp(-this.gamma*t);
   this.omega=(this.omega0+this.beta/this.gamma)*expTerm-(this.beta/this.gamma);
   this.theta=this.theta0+(this.omega0+this.beta/this.gamma)*((1-expTerm)/this.gamma)-(this.beta/this.gamma)*t;

   const tDrop=2.3;
   if(t<tDrop){
    this.ballOmega*=Math.exp(-0.36*0.016);
    this.ballTheta+=this.ballOmega*0.016;
    this.ballR=224;
   }else{
    const u=Math.min(1,(t-tDrop)/0.45);
    const smoothDrop=3*u*u-2*u*u*u;
    this.ballR=224-(224-146)*smoothDrop;

    const sectorAngle=(2*Math.PI)/8;
    const targetWorldPocket=this.theta+this.targetSector*sectorAngle+sectorAngle/2;
    const tau=Math.max(0,t-(tDrop+0.45));
    this.ballTheta=targetWorldPocket+0.6*Math.exp(-6.0*tau);
   }

   this.updatePointer(this.theta,this.omega,now);
  }
 }

 updatePointer(theta,omega,now){
  const numPegs=8;
  const sectorAngle=(2*Math.PI)/numPegs;
  const ptrAngle=(3*Math.PI)/2;
  const contactThresh=0.048;

  let inContact=false;
  for(let k=0;k<numPegs;k++){
   const pegWorld=((theta+k*sectorAngle)%(2*Math.PI)+2*Math.PI)%(2*Math.PI);
   const diff=((pegWorld-ptrAngle)%(2*Math.PI)+2*Math.PI)%(2*Math.PI);

   if(diff>=2*Math.PI-contactThresh&&diff<2*Math.PI){
    const s=(diff-(2*Math.PI-contactThresh))/contactThresh;
    this.pointerPhi=this.pointerMaxDeflection*s;
    this.lastPegContact=k;
    inContact=true;
    break;
   }
  }

  if(!inContact&&this.lastPegContact>=0){
   this.pointerReleaseTime=now;
   this.lastPegContact=-1;
   if(this.onTick)this.onTick(omega);
  }

  if(!inContact&&this.pointerReleaseTime>0){
   const tau=(now-this.pointerReleaseTime)/1000;
   if(tau<0.25){
    const zeta=0.24,wn=56.0,wd=wn*Math.sqrt(1-zeta*zeta);
    this.pointerPhi=this.pointerMaxDeflection*Math.exp(-zeta*wn*tau)*Math.cos(wd*tau);
   }else{
    this.pointerPhi=0;
   }
  }
 }
}

function drawRouletteCanvas(ctx,engine,width=600,height=600){
 if(!ctx)return;
 ctx.clearRect(0,0,width,height);
 const cx=width/2,cy=height/2;

 // 1. Outer Obsidian-Navy Rim (r: 232 -> 260)
 ctx.save();
 const rimGrad=ctx.createRadialGradient(cx,cy,228,cx,cy,260);
 rimGrad.addColorStop(0,'#0f172a');
 rimGrad.addColorStop(0.5,'#090d16');
 rimGrad.addColorStop(1,'#1e293b');
 ctx.beginPath();
 ctx.arc(cx,cy,260,0,Math.PI*2);
 ctx.fillStyle=rimGrad;
 ctx.fill();

 ctx.strokeStyle='#475569';
 ctx.lineWidth=2;
 ctx.stroke();

 ctx.beginPath();
 ctx.arc(cx,cy,256,-Math.PI*0.75,-Math.PI*0.25);
 ctx.strokeStyle='rgba(255,255,255,0.14)';
 ctx.lineWidth=3;
 ctx.stroke();
 ctx.restore();

 // 2. Stator Ball Track (r: 200 -> 232)
 ctx.save();
 const trackGrad=ctx.createRadialGradient(cx,cy,198,cx,cy,232);
 trackGrad.addColorStop(0,'#1e293b');
 trackGrad.addColorStop(0.45,'#334155');
 trackGrad.addColorStop(0.85,'#1e293b');
 trackGrad.addColorStop(1,'#0f172a');
 ctx.beginPath();
 ctx.arc(cx,cy,232,0,Math.PI*2);
 ctx.fillStyle=trackGrad;
 ctx.fill();
 ctx.strokeStyle='rgba(15,23,42,0.7)';
 ctx.lineWidth=2;
 ctx.stroke();
 ctx.restore();

 // 3. 8 Precision Diamond Deflectors (r: 216)
 for(let k=0;k<8;k++){
  const a=(22.5+k*45)*(Math.PI/180);
  const dx=cx+216*Math.cos(a),dy=cy+216*Math.sin(a);
  ctx.save();
  ctx.translate(dx,dy);
  ctx.rotate(a+Math.PI/4);
  ctx.fillStyle='#e2e8f0';
  ctx.fillRect(-3.5,-3.5,7,7);
  ctx.strokeStyle='#475569';
  ctx.lineWidth=1;
  ctx.strokeRect(-3.5,-3.5,7,7);
  ctx.restore();
 }

 // 4. Inward Drop Flange Bevel (r: 176 -> 200)
 ctx.save();
 const flangeGrad=ctx.createRadialGradient(cx,cy,174,cx,cy,200);
 flangeGrad.addColorStop(0,'#0f172a');
 flangeGrad.addColorStop(0.6,'#1e293b');
 flangeGrad.addColorStop(1,'#475569');
 ctx.beginPath();
 ctx.arc(cx,cy,200,0,Math.PI*2);
 ctx.fillStyle=flangeGrad;
 ctx.fill();
 ctx.restore();

 // 5. Rotating Rotor Disc (r: 62 -> 176)
 const sectorAngle=(2*Math.PI)/8;
 const topics=['DATA','QUALITY','MODELS','RELATION','NORM','SQL','ANALYTIC','GOVERN'];
 ctx.save();
 ctx.translate(cx,cy);
 ctx.rotate(engine.theta);

 for(let k=0;k<8;k++){
  const a0=k*sectorAngle,a1=(k+1)*sectorAngle;
  ctx.beginPath();
  ctx.moveTo(0,0);
  ctx.arc(0,0,176,a0,a1);
  ctx.closePath();
  const isOdd=k%2===0;
  const sectorGrad=ctx.createRadialGradient(0,0,62,0,0,176);
  if(isOdd){
   sectorGrad.addColorStop(0,'#0f172a');
   sectorGrad.addColorStop(1,'#1e293b');
  }else{
   sectorGrad.addColorStop(0,'#1e3a8a');
   sectorGrad.addColorStop(1,'#1d4ed8');
  }
  ctx.fillStyle=sectorGrad;
  ctx.fill();
  ctx.strokeStyle='#475569';
  ctx.lineWidth=1.5;
  ctx.stroke();

  ctx.save();
  ctx.rotate(a0+sectorAngle/2);
  ctx.fillStyle='#f8fafc';
  ctx.font='700 17px Inter, system-ui, sans-serif';
  ctx.textAlign='center';
  ctx.textBaseline='middle';
  ctx.fillText(String(k+1).padStart(2,'0'),152,0);

  ctx.fillStyle='#93c5fd';
  ctx.font='600 8px Inter, system-ui, sans-serif';
  ctx.fillText(topics[k%8],122,0);
  ctx.restore();
 }

 for(let k=0;k<8;k++){
  const pa=k*sectorAngle;
  const px=176*Math.cos(pa),py=176*Math.sin(pa);
  ctx.beginPath();
  ctx.arc(px,py,3.2,0,Math.PI*2);
  ctx.fillStyle='#f8fafc';
  ctx.fill();
  ctx.strokeStyle='#334155';
  ctx.lineWidth=1;
  ctx.stroke();
 }
 ctx.restore();

 // 6. Central Hub & Cap (r: 0 -> 62)
 ctx.save();
 const turretGrad=ctx.createRadialGradient(cx,cy,0,cx,cy,62);
 turretGrad.addColorStop(0,'#334155');
 turretGrad.addColorStop(0.55,'#1e293b');
 turretGrad.addColorStop(1,'#0f172a');
 ctx.beginPath();
 ctx.arc(cx,cy,62,0,Math.PI*2);
 ctx.fillStyle=turretGrad;
 ctx.fill();
 ctx.strokeStyle='#64748b';
 ctx.lineWidth=2;
 ctx.stroke();

 for(let s=0;s<4;s++){
  const sa=s*Math.PI/2;
  ctx.save();
  ctx.translate(cx,cy);
  ctx.rotate(sa);
  ctx.fillStyle='#94a3b8';
  ctx.fillRect(-3,-48,6,36);
  ctx.beginPath();
  ctx.arc(0,-48,5,0,Math.PI*2);
  ctx.fill();
  ctx.strokeStyle='#334155';
  ctx.lineWidth=1;
  ctx.stroke();
  ctx.restore();
 }

 ctx.beginPath();
 ctx.arc(cx,cy,24,0,Math.PI*2);
 ctx.fillStyle='#1d4ed8';
 ctx.fill();
 ctx.strokeStyle='#93c5fd';
 ctx.lineWidth=1.5;
 ctx.stroke();
 ctx.fillStyle='#ffffff';
 ctx.font='700 10px Inter, system-ui, sans-serif';
 ctx.textAlign='center';
 ctx.textBaseline='middle';
 ctx.fillText('HSB',cx,cy-4);
 ctx.font='700 7px Inter, system-ui, sans-serif';
 ctx.fillText('3102E',cx,cy+5);
 ctx.restore();

 // 7. Counter-Rotating Ball
 if(engine.ballR>0){
  const bx=cx+engine.ballR*Math.cos(engine.ballTheta);
  const by=cy+engine.ballR*Math.sin(engine.ballTheta);
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(bx+2,by+3,8.5,7,0,0,Math.PI*2);
  ctx.fillStyle='rgba(0,0,0,0.5)';
  ctx.fill();
  const ballGrad=ctx.createRadialGradient(bx-2.5,by-2.5,1,bx,by,8.5);
  ballGrad.addColorStop(0,'#ffffff');
  ballGrad.addColorStop(0.5,'#f4eee1');
  ballGrad.addColorStop(1,'#9e9382');
  ctx.beginPath();
  ctx.arc(bx,by,8.5,0,Math.PI*2);
  ctx.fillStyle=ballGrad;
  ctx.fill();
  ctx.restore();
 }

 // 8. Spring-Loaded Pointer Needle at 12 o'clock (Apex)
 ctx.save();
 ctx.translate(cx,cy-208);
 ctx.rotate(engine.pointerPhi);
 ctx.beginPath();
 ctx.moveTo(0,36);
 ctx.lineTo(-6,0);
 ctx.lineTo(6,0);
 ctx.closePath();
 const ptrGrad=ctx.createLinearGradient(-6,0,6,0);
 ptrGrad.addColorStop(0,'#fcedc7');
 ptrGrad.addColorStop(0.5,'#caa14e');
 ptrGrad.addColorStop(1,'#6e4f16');
 ctx.fillStyle=ptrGrad;
 ctx.fill();
 ctx.strokeStyle='#3e2808';
 ctx.lineWidth=1;
 ctx.stroke();

 ctx.beginPath();
 ctx.arc(0,0,7.5,0,Math.PI*2);
 ctx.fillStyle='#fff2cc';
 ctx.fill();
 ctx.strokeStyle='#7a5716';
 ctx.lineWidth=1.5;
 ctx.stroke();
 ctx.restore();
}

/* ---------- Theatrical Card Unseal Animation ---------- */
let currentUnsealedId='';
let unsealBusy=false;

function buildUnsealStage(p){
 const slot=p.slot||1,total=p.total_slots||2;
 const lec=(p.lecture_ids||[]).join(', ');
 const qid=h(p.question_id||'—');
 return `<div class="c9-unseal-stage" id="unseal-stage" data-unseal-phase="intro" role="region" aria-label="Nghi thức mở niêm phong câu hỏi">
  <div class="c9-unseal-ambience" aria-hidden="true"></div>
  <div class="c9-dossier-wrapper" id="dossier-wrapper">
   <div class="c9-env-back">
    <div class="c9-env-emboss">ORAL EXAM STUDIO · KỲ THI VẤN ĐÁP CHÍNH THỨC</div>
   </div>
   <div class="c9-dossier-card" id="dossier-card">
    <div class="c9-card-face c9-card-back">
     <div class="c9-card-watermark">
      <div class="c9-watermark-crest">
       <span class="c9-crest-badge">OES</span>
       <h3>BỘ CÂU HỎI THI VẤN ĐÁP CHÍNH THỨC</h3>
       <p>OFFICIAL ORAL EXAMINATION DOSSIER</p>
      </div>
      <div class="c9-watermark-ribbon">
       <span>CÂU 0${slot} / 0${total}</span>
       <span>BÀI ${h(lec)}</span>
       <span>MÃ: ${qid}</span>
      </div>
      <small class="c9-watermark-notice">NIÊM PHONG HỌC THUẬT · BẢO MẬT ĐỀ THI</small>
     </div>
    </div>
    <div class="c9-card-face c9-card-front">
     ${renderQuestion(p)}
    </div>
   </div>
   <div class="c9-env-front">
    <div class="c9-env-pocket">
     <span class="c9-env-label">HỌC VIỆN HSB · HỘI ĐỒNG CHẤM THI VẤN ĐÁP</span>
     <span class="c9-env-slot-tag">CÂU 0${slot}</span>
    </div>
   </div>
   <div class="c9-env-flap" id="dossier-flap">
    <div class="c9-flap-triangle"></div>
   </div>
   <div class="c9-wax-seal" id="dossier-wax">
    <div class="c9-wax-body">
     <div class="c9-wax-stamp">
      <span class="c9-wax-crest">HSB</span>
      <span class="c9-wax-code">3102E</span>
     </div>
    </div>
    <div class="c9-wax-shards" id="wax-shards" aria-hidden="true"></div>
   </div>
  </div>
 </div>`;
}

function spawnWaxShards(container){
 if(!container)return;
 container.innerHTML='';
 for(let i=0;i<12;i++){
  const shard=document.createElement('i');
  shard.className='c9-wax-shard-p';
  shard.setAttribute('aria-hidden','true');
  const angle=(i*30+(Math.random()-0.5)*20)*(Math.PI/180);
  const dist=50+Math.random()*80;
  const dx=Math.cos(angle)*dist;
  const dy=Math.sin(angle)*dist;
  const spin=(Math.random()-0.5)*420;
  const size=5+Math.random()*6;
  shard.style.setProperty('--dx',`${dx.toFixed(1)}px`);
  shard.style.setProperty('--dy',`${dy.toFixed(1)}px`);
  shard.style.setProperty('--spin',`${spin.toFixed(0)}deg`);
  shard.style.setProperty('--sz',`${size.toFixed(1)}px`);
  container.appendChild(shard);
 }
}

function triggerCardUnseal(p){
 const qid=p.question_id||'';
 const screen=$('screen');
 if(!screen)return;

 const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false;
 if(reduced){
  currentUnsealedId=qid;
  paint(renderQuestion(p));
  return;
 }

 currentUnsealedId=qid;
 unsealBusy=false;
 paint(renderQuestion(p));
 return;
 screen.innerHTML=buildUnsealStage(p);

 const stage=$('unseal-stage');
 const wax=$('dossier-wax');
 const shards=$('wax-shards');

 setTimeout(()=>{
  if(!stage)return;
  stage.dataset.unsealPhase='wax-fracture';
  playWaxCrack();
  if(wax)wax.classList.add('is-fractured');
  spawnWaxShards(shards);
 },400);

 setTimeout(()=>{
  if(!stage)return;
  stage.dataset.unsealPhase='flap-unfold';
  playUnsealFlap();
 },750);

 setTimeout(()=>{
  if(!stage)return;
  stage.dataset.unsealPhase='card-slide';
 },1100);

 setTimeout(()=>{
  if(!stage)return;
  stage.dataset.unsealPhase='card-turnover';
 },1400);

 setTimeout(()=>{
  unsealBusy=false;
  paint(renderQuestion(p));
 },1850);
}

/** Build the Editorial Broadcast Draw Sequencer / revealed question stage. */
function c9BuildScreen(dto, questionBody, isJustRevealed=false){
 const slot=dto.slot||1;
 const name=h(dto.studentName||dto.student_name||'');
 const genericName=!clean(dto.studentName||dto.student_name||'')||String(dto.studentName||dto.student_name||'').trim()==='Quay câu hỏi nhanh';
 const sid=h(dto.studentId||dto.student_id||'');
 const isQuestion=dto.type==='question';
 const lecId=Array.isArray(dto.lecture_ids)&&dto.lecture_ids.length?dto.lecture_ids[0]:(dto.lecture||1);
 const pad=n=>String(n).padStart(2,'0');
 const topic=dto.topic_vi?shortTopicLabel(dto.topic_vi):(PROJ_SCENES[(lecId-1)%PROJ_SCENES.length]||('TOPIC'+lecId));
 const qid=dto.question_id||dto.id||'';
 const reelCells=value=>Array.from({length:isQuestion?1:C9.CELLS},()=>`<span class="c9-reel-symbol">${value}</span>`).join('');
 const checkSvg='<svg class="draw-check-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8.5 6.5 11.5 12.5 4.5"/></svg>';
 const cols=[
  {idx:0,num:'01',label:'Bài',val:isQuestion?pad(lecId):'—',idleSub:'Phạm vi bài',stopLabel:'Chốt bài học'},
  {idx:1,num:'02',label:'Chủ đề',val:isQuestion?h(topic):'—',idleSub:'Trọng tâm',stopLabel:'Chốt chủ đề'},
  {idx:2,num:'03',label:'Mã câu',val:isQuestion?h(qid):'—',idleSub:'Mã câu hỏi',stopLabel:'Chốt mã câu hỏi'}
 ];

 const revealBadge=dto.preview?'CÂU MẪU':slot===2?'CÂU 02 · ĐÃ MỞ':'CÂU 01 · SẴN SÀNG';
 const difficulty=clean(dto.difficulty_label)?`<span>${h(dto.difficulty_label)}</span>`:'';
 return `<div class="c9-overlay proj-roll m-panel m-stage-frame ${isQuestion?'is-question-screen':'is-draw-screen'} ${isJustRevealed?'is-just-revealed':''}" data-phase="${isQuestion?'revealed':'locking'}" ${isQuestion?'':'data-locks="0" data-active-col="0"'} aria-live="off">
  <div class="c9-ambience" aria-hidden="true"><span></span><span></span><span></span></div>
  <div class="m-speedlines" aria-hidden="true"></div>
  <div class="proj-confetti-layer" aria-hidden="true"></div>
  <div class="c9-reveal-rays" aria-hidden="true"></div>
  <div class="c9-stage">
   <span class="m-chapter" aria-hidden="true">CÂU ${pad(slot)} // ORAL EXAM</span>
   ${isQuestion?'<span class="m-vlabel" aria-hidden="true">VẤN ĐÁP</span>':''}
   <div class="c9-stage-top">
    <div class="c9-stage-identity">
     <img class="c9-stage-diamond" src="assets/brand-mark-reverse.svg" width="34" height="34" alt="">
     <span>ORAL EXAM <small>KỲ THI VẤN ĐÁP</small></span>
    </div>
    <div class="c9-stage-controls">
     <button type="button" class="c9-sound" aria-pressed="${soundOn}" aria-label="${soundOn?'Tắt âm thanh rút đề':'Bật âm thanh rút đề'}">${soundOn?'♪ ÂM THANH BẬT':'♪ ÂM THANH TẮT'}</button>
    </div>
   </div>
   <div class="c9-stage-intro">
    <span class="c9-stage-kicker">${isQuestion?'':'<i class="draw-live-dot" aria-hidden="true"></i>'}${dto.preview?'Bản xem thử · Câu mẫu':slot===2?'Câu 02 · Mở câu':'Câu 01 · Rút câu'}</span>
    <p class="c9-student-label">${genericName?'Cả lớp':name}${sid?` <span>· ${sid}</span>`:''}</p>
   </div>
   <div class="c9-slot ${isQuestion?'':'draw-deck'}" role="group" aria-label="Ba vòng chọn bài học, chủ đề và mã câu hỏi">
    ${isQuestion?'':'<div class="draw-progress" aria-hidden="true"><span></span></div>'}
    ${isQuestion?'':`<div class="draw-deck-head"><div class="draw-deck-title"><strong>Đang rút câu</strong><span>Ngẫu nhiên · không lặp trong vòng</span></div><div class="draw-deck-meta"><span class="draw-lock-count" data-draw-count>0/3 cột</span></div></div>`}
    <div class="c9-slot-reels">
     ${cols.map(c=>`<div class="proj-reel c9-reel m-omikuji ${isQuestion?'is-confirmed':(c.idx===0?'is-active':'')}" ${isQuestion?'':`data-c9-stop-reel="${c.idx}" role="button" tabindex="0" aria-label="${c.stopLabel}"`}><span class="m-tag m-omikuji-idx" aria-hidden="true">${c.num}</span><span class="m-lock-stamp" aria-hidden="true">OK</span><div class="draw-col-head"><span class="c9-reel-label">${isQuestion?c.label:`${c.num} · ${c.label}`}</span><span class="draw-col-check" aria-hidden="true">${checkSvg}</span></div><div class="c9-reel-window ${isQuestion?'has-landed':''}" data-reel="${c.idx}"><div class="c9-reel-strip">${reelCells(c.val)}</div></div><small class="c9-proj-reel-sub">${isQuestion?'Đã xác nhận':c.idleSub}</small></div>`).join('')}
    </div>
    ${isQuestion?'':`<div class="draw-deck-foot"><span class="c9-slot-indicator" data-c9-status data-roll-status role="status" aria-live="polite">Đang rút…</span><button type="button" class="draw-skip-btn" data-draw-skip>Chốt ngay · <kbd>Space</kbd></button></div>`}
   </div>
   <div class="c9-result m-reveal" data-c9-result ${isQuestion?'':'hidden'}>
    <div class="m-seal" aria-hidden="true">${slot===2?'ĐÃ MỞ':'OK'}</div>
    <div class="c9-ticket-stub m-ribbon" aria-hidden="true"><span>Câu</span><b>${pad(slot)}</b>${difficulty}</div>
    <div class="c9-ticket-content">
     <div class="c9-result-head">
      <span class="c9-result-kicker" data-roll-kicker>${dto.preview?'Bản xem thử · Câu mẫu':slot===2?'Câu 02 · Bạn trình bày':'Câu 01 · Bạn trình bày'}</span>
      <strong data-roll-title data-c9-qid>${isQuestion?h(qid):'Đang chuẩn bị rút đề'}</strong>
     </div>
     <div class="c9-ticket-topic-badge" data-c9-icon data-roll-badge>${topicIconSVG(lecId)}</div>
     <div data-roll-description class="c9-result-question-body">
      ${isQuestion?(questionBody||renderQuestion(dto)):`<p class="c9-proj-result-hint">Bài ${pad(lecId)} · ${slot===2?'Câu thứ hai đã mở niêm phong.':'Câu thứ hai vẫn giữ kín đến khi giảng viên mở.'} Chúc bạn tự tin trình bày.</p>`}
     </div>
    </div>
    <div class="c9-ticket-footer">
     <span class="c9-ticket-owner"><small>${genericName?'Người trình bày':'Đến lượt bạn'}</small>${genericName?'Cả lớp':name}</span>
     <span class="c9-ticket-timer-display" id="proj-card-timer">Còn <strong>02:00</strong></span>
     ${dto.preview?'<button type="button" class="c9-preview-again" data-projector-preview>Quay thử lại</button>':''}
    </div>
   </div>
   <div class="c9-stage-footer"><span>${dto.preview?'Câu mẫu · Không phải đề thi thật':'Mỗi câu một lượt trong vòng'}</span><span>${dto.preview?'Mở từ tab Quay câu hỏi để nhận câu thi':'Màn chiếu không hiện đáp án'}</span></div>
  </div>
  ${isQuestion?`<div class="c9-pop-badge" aria-hidden="true"><span>✦</span><strong>${revealBadge}</strong><span>✦</span></div>`:''}
 </div>`;
}

async function runCasinoOnProjector(dto){
 if(c9Active)return;
 c9Active=true;c9SkipFlag=false;c9SkipBroadcast=false;c9ValuesResolve=null;
 const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false;
 const screen=$('screen');
 if(!screen){c9Active=false;return;}
 const pendingQuestion=dto._targetQuestion?sanitizeProjectorDTO(dto._targetQuestion):null;
 const fallbackValues=buildDrawValues(pendingQuestion||dto);

 // Build the cinema layout in the projector screen element.
 screen.innerHTML=c9BuildScreen(dto);
 arenaLighting.init();
 arenaLighting.setState('locking');

 // Update projector header
 const meta=$('meta');if(meta)meta.textContent='Đang rút câu…';

 const strips=[...screen.querySelectorAll('.c9-reel-strip')];
 const cells=strips.map(s=>[...s.children]);
 const windows=[...screen.querySelectorAll('.c9-reel-window')];
 const reelEls=[...screen.querySelectorAll('.c9-reel')];
 const statusEl=screen.querySelector('[data-c9-status]');
 const resultEl=screen.querySelector('[data-c9-result]');
 const qidEl=screen.querySelector('[data-c9-qid]');
 const stageEl=screen.querySelector('.c9-stage');
 const overlayRoot=screen.querySelector('.c9-overlay');

 // Click anywhere on the rolling stage (outside buttons/columns) to jump straight to reveal.
 const skipBtn=screen.querySelector('[data-draw-skip]');
 if(skipBtn){skipBtn.addEventListener('click',e=>{e.stopPropagation();c9SkipFlag=true;});}
 if(overlayRoot){
  overlayRoot.addEventListener('click',e=>{
   if(!c9Active||e.target.closest('button,[data-c9-stop-reel]'))return;
   c9SkipFlag=true;
  });
 }

 const canvas=screen.querySelector('#theatre-wheel');
 const canvasCtx=canvas?.getContext?.('2d')||null;
 const wheelEngine=canvasCtx?new WheelPhysicsEngine({
  onTick:(w)=>{tick();playPegTick(w/10);},
  onLand:()=>{}
 }):null;

 // Measure reel window heights after paint (matches --reel-cell-h: 96px on desktop).
 const heights=windows.map(w=>w.getBoundingClientRect().height||96);

 const topicCycle=[...new Set([fallbackValues[1],...PROJ_SCENES])];
 const qidCycle=[...new Set([fallbackValues[2],'Q01','Q17','Q32','Q46','Q68','Q91','Q112','Q208','Q319'])];
 const cycles=[
  Array.from({length:8},(_,i)=>c9pad(i+1)),
  topicCycle,
  qidCycle
 ];
 const state=cycles.map(cycle=>({
  cycle,
  p:Math.floor(Math.random()*cycle.length)*C9.CELLS+Math.random(),
  p0:0,P:0,
  spinStart:0,landed:false
 }));
 let values=[...fallbackValues];
 let locked=false,raf=0,lastTs=0,lastTick=0,t0=0,burstLaunched=false;
 const countEl=screen.querySelector('[data-draw-count]');

 function syncDeckState(){
  const lockedCount=state.filter(r=>r.landed).length;
  const nextActive=state.findIndex(r=>!r.landed);
  if(overlayRoot){
   overlayRoot.dataset.locks=String(lockedCount);
   overlayRoot.dataset.activeCol=nextActive===-1?'done':String(nextActive);
  }
  if(countEl)countEl.textContent=`${lockedCount}/3 cột`;
  reelEls.forEach((el,idx)=>{
   el.classList.toggle('is-active',!state[idx].landed&&idx===nextActive);
  });
 }

 function moveStrip(i,y){
  if(strips[i])strips[i].style.transform=`translateY(${y}px)`;
 }
 function renderReel(i){
  const st=state[i],L=st.cycle.length,fl=Math.floor(st.p),f=st.p-fl;
  moveStrip(i,(f-C9.CENTER)*heights[i]);
  for(let k=0;k<C9.CELLS;k++)cells[i][k].textContent=st.cycle[((fl+C9.CENTER-k)%L+L)%L];
 }
 function landReel(i){
  const st=state[i];if(st.landed)return;st.landed=true;
  st.p=st.P;renderReel(i);cells[i][C9.CENTER].textContent=values[i];
  moveStrip(i,-C9.CENTER*heights[i]);
  windows[i].classList.remove('is-spinning');windows[i].classList.add('has-landed');
  reelEls[i].classList.remove('is-active');
  reelEls[i].classList.add('is-confirmed','is-locked-pop');
  const sub=reelEls[i].querySelector('.c9-proj-reel-sub');
  if(sub)sub.textContent='Đã chốt';
  syncDeckState();
  if(statusEl){
   const remaining=state.filter(r=>!r.landed).length;
   statusEl.textContent=remaining
    ?`Đã chốt ${['Bài','Chủ đề','Mã câu'][i]} ${values[i]} · còn ${remaining} cột`
    :`Xong · ${values[2]}`;
  }
  if(i===2&&stageEl)stageEl.dataset.finale='landed';
  c9Sound(i===2?'win':'land');
  windows[i].classList.add('c9-flash');setTimeout(()=>windows[i].classList.remove('c9-flash'),420);
  if(!c9SkipFlag&&!reduced){projCelebrate.burst('pop');projSparkBurst(windows[i]);}
 }
 function celebrate(){
  if(burstLaunched||c9SkipFlag||reduced)return;
  burstLaunched=true;
  projCelebrate.burst('full');
 }

 function frame(ts){
  const dt=lastTs?Math.min(64,ts-lastTs):16;lastTs=ts;
  let alive=false;

  if(canvasCtx&&wheelEngine){
   wheelEngine.step(ts);
   drawRouletteCanvas(canvasCtx,wheelEngine,600,600);
  }

  for(let i=0;i<3;i++){
   const st=state[i];if(st.landed)continue;alive=true;
   if(c9SkipFlag&&locked){landReel(i);continue;}
   if(!locked){
    st.p=(st.p+C9.SPEED[i]*.18*dt/1000)%96;renderReel(i);continue;
   }
   const cruise=C9.SPEED[i]*(C9.DUR[i]-C9.BRAKE)/1000;
   const pc=st.p0+cruise,P=Math.ceil(pc+.001),t=ts-t0;
   st.P=P;
   if(t>=C9.DUR[i]-C9.BRAKE){
    const x=Math.min(1,(t-(C9.DUR[i]-C9.BRAKE))/C9.BRAKE);let p;
    if(i===2){const Po=P+.32;p=x<.7?pc+(Po-pc)*c9EaseOut(x/.7):Po-(Po-P)*c9Smooth((x-.7)/.3);}
    else p=pc+(P-pc)*c9EaseOut(x);
    st.p=p;
    if(x>=1){landReel(i);continue;}
   }else{
    const rampDur=240,rampT=Math.min(1,t/rampDur);
    const rampFactor=0.4+0.6*c9EaseOut(rampT);
    st.p=st.p0+C9.SPEED[i]*rampFactor*t/1000;
    if(t<rampDur&&ts-lastTick>110){c9Sound('spinup');lastTick=ts;}
   }
   renderReel(i);
   if(ts-lastTick>72){c9Sound('tick');lastTick=ts;}
  }

  if(alive)raf=requestAnimationFrame(frame);
  else raf=0;
 }

 if(!reduced)raf=requestAnimationFrame(frame);

 const valuesFromChannel=(Array.isArray(dto.values)&&dto.values.length===3)?dto.values:await new Promise(res=>{c9ValuesResolve=res;setTimeout(()=>{res(fallbackValues);},2400);});
 values=valuesFromChannel;
 locked=true;
 state.forEach(st=>{st.p0=st.p;});
 screen.querySelectorAll('[data-c9-stop-reel]').forEach(col=>{
  const lockThisCol=()=>{
   const i=Number(col.dataset.c9StopReel);
   if(!Number.isInteger(i)||i<0||i>=state.length||state[i].landed)return;
   landReel(i);
   if(state.every(reel=>reel.landed))stopBallTrackNoise();
  };
  col.addEventListener('click',lockThisCol);
  col.addEventListener('keydown',e=>{
   if(e.key==='Enter'||e.key===' '||e.code==='Space'){e.preventDefault();e.stopPropagation();lockThisCol();}
  });
 });
 windows.forEach(w=>w.classList.add('is-spinning'));
 syncDeckState();
 if(statusEl)statusEl.textContent='Đang quay… chạm cột để chốt sớm';
 lastTs=0;t0=performance.now();

 if(overlayRoot)overlayRoot.dataset.phase='spinning';
 startBallTrackNoise(1.4);

 if(reduced){
  state.forEach((st,i)=>{st.P=st.p;landReel(i);});
  stopBallTrackNoise();
 }else if(!raf)raf=requestAnimationFrame(frame);

 await new Promise(res=>{
  const watchdog=setTimeout(()=>{c9SkipFlag=true;res();},2000);
  const check=()=>{if(state.every(s=>s.landed)||c9SkipFlag){clearTimeout(watchdog);res();}else setTimeout(check,40);};
  check();
 });
 if(raf){cancelAnimationFrame(raf);raf=0;}
 state.forEach((_,i)=>landReel(i));
 stopBallTrackNoise();

 if(qidEl)qidEl.textContent=values[2]||'—';
 const iconEl=screen.querySelector('[data-c9-icon]');
 if(iconEl&&values[0])iconEl.innerHTML=topicIconSVG(Number(values[0]));
 if(resultEl)resultEl.hidden=false;
 if(stageEl)stageEl.dataset.phase='revealed';
 if(overlayRoot)overlayRoot.dataset.phase='revealed';
 if(statusEl)statusEl.textContent=`Xong · ${values[2]||'—'}`;
 celebrate();

 // Brief composed pause so the class registers the locked 3-column summary before opening the card.
 if(!reduced&&!c9SkipFlag){
  await new Promise(res=>setTimeout(res,460));
 }

 c9Active=false;
 if(pendingQuestion){
  payload=sanitizeProjectorDTO(pendingQuestion);
  lastRevealedQid=payload.question_id||'';
  lastKey='';
  pendingCelebrate=true;
  render();
 }else if(dto.preview&&payload?.type!=='question'){
  payload={...PREVIEW_QUESTION};
  lastRevealedQid=payload.question_id||'';
  lastKey='';
  pendingCelebrate=true;
  render();
 }else if(payload?.type==='question'){
  lastRevealedQid=payload.question_id||'';
  lastKey='';
  pendingCelebrate=true;
  render();
 }
 if(!c9SkipBroadcast){
  c9SkipBroadcast=true;
  channel?.postMessage({type:'skip-ack'});
  sharedChannel?.postMessage({type:'skip-ack'});
 }
}

/* ---------- main loop ---------- */
/* The console pushes a snapshot every second. Two rules keep the screen correct:
 *
 *   1. A snapshot that carries the same question must never re-render it (that would
 *      restart the roulette and the speech), so the render key ignores the timer.
 *   2. A single missed beat must never erase the question the candidate is reading.
 *      The waiting screen appears only when the console explicitly says "waiting", or
 *      when nothing was ever received. Silence keeps the last question on screen.
 */
function markJustRevealed(){
 if(revealResetTimer)clearTimeout(revealResetTimer);
 revealResetTimer=setTimeout(()=>{
  document.querySelector('.c9-overlay.is-just-revealed')?.classList.remove('is-just-revealed');
 },1400);
}
/* One polite verdict line for screen readers. The visual pop badge stays decorative
 * (aria-hidden), and this node is created once so the verdict is spoken a single time
 * when a question is revealed — never on the timer's animation frames. */
let revealStatusNode=null,revealStatusText='';
function revealStatus(text=''){
 if(text===revealStatusText)return;
 revealStatusText=text;
 if(!revealStatusNode){
  revealStatusNode=document.createElement('p');
  revealStatusNode.className='proj-verdict-status';
  revealStatusNode.setAttribute('role','status');
  revealStatusNode.setAttribute('aria-live','polite');
  revealStatusNode.setAttribute('aria-atomic','true');
  const hidden=[['position','absolute'],['width','1px'],['height','1px'],['margin','-1px'],['padding','0'],['border','0'],['overflow','hidden'],['clip-path','inset(50%)'],['white-space','nowrap']];
  for(const [prop,value] of hidden)revealStatusNode.style.setProperty(prop,value);
  (document.body||document.documentElement).appendChild(revealStatusNode);
 }
 revealStatusNode.textContent=text;
}
function render(){
 const forceCelebrate=pendingCelebrate;
 pendingCelebrate=false;
 const p=payload;
 const key=JSON.stringify({...p,time:null});
 if(key!==lastKey||forceCelebrate){
  if(p.type==='question'&&c9Active&&!forceCelebrate){
   if(c9SkipFlag)c9Active=false;
   else return;
  }
  const prevQuestionId=lastRevealedQid;
  lastKey=key;
  const meta=$('meta');
  const prevPhase=phase;
  phase=p.type==='rolling'?'rolling':(p.type==='question'?'question':'waiting');
  paintUnderstage(phase==='question'&&p.paused?'paused':phase);

  if(meta){
   const lecLabel=(p.lecture_ids||[]).filter(Boolean).map(n=>String(n).padStart(2,'0')).join(', ')||'01';
   meta.textContent=p.type==='question'
    ?`Câu ${String(p.slot||1).padStart(2,'0')} · Bài ${lecLabel}`
    :p.type==='rolling'?'Đang rút câu…':'Màn chiếu';
  }

  if(phase==='rolling'){
   hasRenderedOnce=true;
   revealStatus('');
   if(!c9Active&&(p.phase==='locking'||p.phase==='spinning')){
    runCasinoOnProjector(p).catch(()=>{c9Active=false;});
   }
   if(p.phase==='spinning'&&Array.isArray(p.values)&&p.values.length===3){
    c9Unlock(p.values);
   }
  }else if(phase==='question'&&!p.paused){
   const isFirstPaint=!hasRenderedOnce;
   hasRenderedOnce=true;
   const isNewQuestion=forceCelebrate||(!isFirstPaint&&Boolean(p.question_id&&p.question_id!==prevQuestionId));
   if(prevPhase!=='question'||isNewQuestion){timeUpAnnounced=false;speakQuestion(p);}
   if(prevPhase!=='question'||isNewQuestion)revealStatusText='';
   lastRevealedQid=p.question_id||'';
   paint(c9BuildScreen(p, renderQuestion(p), isNewQuestion));
   revealStatus(p.preview?'Câu mẫu':`Câu ${String(p.slot||1).padStart(2,'0')} · ${(p.slot||1)===2?'Đã mở':'Sẵn sàng'}`);
   if(isNewQuestion){
    markJustRevealed();
    projConfettiBurst();
    if(!forceCelebrate){
     arenaLighting.setState('revealed');
     projCelebrate.burst('full');
     c9Sound('win');
    }
   }else if(isFirstPaint){
    arenaLighting.setState('standby');
   }
  }else if(phase==='question'&&p.paused){
   hasRenderedOnce=true;
   paint(`<div class="proj-idle"><div class="proj-idle-mark" aria-hidden="true">❚❚</div><h2 class="m-prompt">Tạm dừng</h2><p class="proj-caption">Giảng viên sẽ tiếp tục.</p></div>`);
  }else{
   arenaLighting.setState('standby');
   revealStatus('');
   paint(renderWaiting(p));
   spokenFor='';
   lastRevealedQid='';
  }
  paintTimer();
 }
 // The timer keeps ticking between DTO updates, using the deadline the console sent.
 if(p.type==='question'&&!p.paused&&phase==='question'&&!timerRaf)paintTimer();
}

function startProjectorPreview(targetQuestion=null){
 if(c9Active)return;
 const target=targetQuestion?sanitizeProjectorDTO(targetQuestion):PREVIEW_QUESTION;
 runCasinoOnProjector({
  ...target,
  type:'rolling',
  phase:'spinning',
  preview:!targetQuestion,
  values:buildDrawValues(target),
  _targetQuestion:target
 }).catch(error=>{
  c9Active=false;
  console.error('Projector preview failed',error);
 });
}

/* The projector's draw-new control runs a local preview on this screen only. There is
 * no server relay: the instructor console is the single source of the live question
 * and delivers it over BroadcastChannel or the shared localStorage key. */
function localDrawDTO(){
 try{
  const raw=localStorage.getItem(SHARED_STATE_KEY);
  if(raw){
   const parsed=sanitizeProjectorDTO(JSON.parse(raw));
   if(parsed&&parsed.type==='question')return parsed;
  }
 }catch{}
 return PREVIEW_QUESTION;
}
function drawDirectOnProjector(){
 const data={dto:localDrawDTO()}; // local preview; no server round-trip
 if(data?.dto?.type==='question'){
  startProjectorPreview(data.dto);
  return;
 }
 startProjectorPreview();
}

document.addEventListener('click',event=>{
 if(event.target.closest('[data-projector-preview]'))drawDirectOnProjector();
});
const drawBtn=$('proj-draw-btn');
if(drawBtn)drawBtn.onclick=drawDirectOnProjector;

function handleIncomingDTO(d){
 if(d?.type==='skip'){c9Skip();return;}
 if(!d||!['question','rolling'].includes(d.type))return;
 payload=sanitizeProjectorDTO(d);
 render();
}
if(channel){
 channel.onmessage=e=>handleIncomingDTO(e.data);
 channel.postMessage({type:'ready'});
}
if(sharedChannel){
 sharedChannel.onmessage=e=>handleIncomingDTO(e.data);
 sharedChannel.postMessage({type:'ready'});
}
window.addEventListener('storage',e=>{
 if(e.key===THEME_KEY){
  if(e.newValue==='dark'||e.newValue==='light')applyTheme(e.newValue,false);
  else if(e.newValue===null)applyTheme(getTheme(),false);
  return;
 }
 if(e.key===SHARED_STATE_KEY&&e.newValue){
  try{
   const d=JSON.parse(e.newValue);
   if(d&&['question','rolling'].includes(d.type))handleIncomingDTO(d);
  }catch{}
 }
});

// Unlock audio on the first user gesture (browsers block autoplay otherwise).
document.addEventListener('pointerdown',unlockAudio,{once:true});
document.addEventListener('keydown',unlockAudio,{once:true});

const fsBtn=$('fullscreen');
function paintFullscreen(){
 if(!fsBtn)return;
 const on=Boolean(document.fullscreenElement);
 fsBtn.textContent=on?'Thu nhỏ (Esc)':'Toàn màn hình';
 fsBtn.setAttribute('aria-pressed',String(on));
 fsBtn.title=on?'Thu nhỏ màn chiếu (Esc)':'Bật toàn màn hình cho màn chiếu';
}
if(fsBtn)fsBtn.onclick=()=>{
 const start=()=>document.documentElement.requestFullscreen?.().catch(()=>{});
 document.fullscreenElement?document.exitFullscreen?.():start();
};
document.addEventListener('fullscreenchange',paintFullscreen);
paintFullscreen();

const themeBtn=$('proj-theme');
if(themeBtn)themeBtn.onclick=toggleTheme;
paintTheme();

const autoBtn=$('autoread');
if(autoBtn)autoBtn.onclick=toggleAutoRead;
paintAutoRead();

// Keyboard shortcuts: A toggles automatic reading, Space skips active roll.
window.addEventListener('keydown',e=>{
 if(e.target?.closest?.('input,textarea,select,[contenteditable="true"]'))return;
 if((e.key===' '||e.code==='Space')&&c9Active){
  if(e.target?.closest?.('[data-c9-stop-reel]'))return; // the column handles its own Space
  e.preventDefault();c9SkipFlag=true;return;
 }
 if(e.key==='a'||e.key==='A'){if(!e.metaKey&&!e.ctrlKey&&!e.altKey){toggleAutoRead();}}
});

setInterval(render,500);
render();
arenaLighting.init();

