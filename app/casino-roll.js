/**
 * Question Draw Theatre — presentation layer only.
 * The instructor-owned caller commits the A/B pair transaction before spin() begins.
 * Never receives the hidden second question, any answer key or the grading rubric.
 */
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const SCENES=['DATA','QUALITY','MODELS','RELATIONS','NORMALIZE','SQL','ANALYTICS','GOVERNANCE'];
const pad=n=>String(n).padStart(2,'0');

import {tr,trf} from './i18n.js';
export function topicIconSVG(lec){
 const i=Number(lec)||1;
 const svgs=[
  '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2"><ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v6c0 1.66 3.58 3 8 3s8-1.34 8-3V5"/><path d="M4 11v6c0 1.66 3.58 3 8 3s8-1.34 8-3v-6"/></svg>',
  '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>',
  '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="6" height="5" rx="1"/><rect x="15" y="4" width="6" height="5" rx="1"/><rect x="9" y="15" width="6" height="5" rx="1"/><path d="M6 9v3a2 2 0 0 0 2 2h4m0 0h4a2 2 0 0 0 2-2V9M12 14v1"/></svg>',
  '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="8" cy="15" r="4"/><path d="m11 12 7-7m-3 0 3 3m-2-1 2 2"/></svg>',
  '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 9v12"/></svg>',
  '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2"><path d="M13 2 4 14h7l-2 8 11-12h-7l2-8z"/></svg>',
  '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="5" r="2.5"/><circle cx="6" cy="19" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="m10.5 7-3 9.5m7-9.5 3 9.5"/></svg>',
  '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/><circle cx="12" cy="16" r="1.5"/></svg>'
 ];
 return svgs[(i-1)%8] || svgs[0];
}

/** Inline preview; no question is drawn by rendering this panel. */
export function casinoReadyPanel({studentName='',studentId='',approvedCount=0,flow='',course={id:'ORAL EXAM',title:'Không gian thi vấn đáp',topics:SCENES}}){
 return `<section class="c9-room" aria-label="${tr('Bàn rút câu hỏi')}">
  <div class="c9-room-top"><div class="c9-live"><i aria-hidden="true"></i> ${tr('Phiên rút đề')} <span class="c9-mark">· ${esc(course.id)}</span></div><span class="c9-room-series">${tr('Câu 01 — 02')}</span></div>
  <div class="c9-room-body"><div class="c9-room-copy"><span class="c9-draw-kicker">${esc(course.id)} · ${tr('Lượt thi vấn đáp')}</span><h2>${tr('Sẵn sàng rút câu hỏi')}</h2><p>${tr('Bắt đầu lượt thi của sinh viên đang chọn. Hệ thống khóa một cặp 2 câu hỏi hợp lệ và công bố câu thứ nhất.')}</p>
  <button type="button" data-act="draw" class="c9-spin-cta"><span class="c9-cta-icon" aria-hidden="true">↻</span><span>${tr('Bắt đầu rút đề')}</span><span class="c9-cta-arrow" aria-hidden="true">→</span></button>
  <span class="c9-room-note">${tr('Cặp câu được lưu trước hiệu ứng. Không rút lại để chọn đề.')}</span></div>
  <div class="c9-pair-card" aria-hidden="true"><div class="c9-pair-card-head"><span>${tr('Cấu trúc lượt thi')}</span><span>${tr('Sẵn sàng')}</span></div>
   <div class="c9-pair-card-body"><div class="c9-pair-slot"><small>${tr('Câu 01')}</small><strong>${tr('Chưa rút')}</strong><span>${tr('5 điểm')}</span></div><div class="c9-pair-slot"><small>${tr('Câu 02')}</small><strong>${tr('Giữ kín')}</strong><span>${tr('5 điểm')}</span></div></div>
   <div class="c9-pair-card-foot"><strong>${tr('Chờ giảng viên bắt đầu')}</strong></div></div></div>
  <footer class="c9-room-foot"><div><span class="c9-room-foot-label">${tr('Sinh viên hiện tại')}</span><strong>${esc(studentName)}</strong><span>${esc(studentId)}</span></div><div><span class="c9-room-foot-label">${tr('Ngân hàng khả dụng')}</span><strong>${Number(approvedCount).toLocaleString('vi-VN')}</strong><span>${tr('câu sẵn sàng')}</span></div><div><span class="c9-room-foot-label">${tr('Cấu trúc đề')}</span><strong>${tr('2 câu')}</strong><span>${tr('5 + 5 điểm · tổng 10')}</span></div></footer>
 </section><aside class="c9-room-aside">${flow}<div class="c9-instructions"><div class="c9-aside-number">${tr('Cặp câu được khóa một lần')}</div><p>${tr('Có thể mở ngay câu thứ hai khi cần hoặc chấm gọn 1 đầu điểm /10. Bỏ qua hiệu ứng không làm đổi kết quả.')}</p><span>${tr('Đáp án và rubric không xuất hiện trên màn hình trình chiếu.')}</span></div></aside>`;
}

let context=null;
function tone(freq,at,dur,type,gain,glide){
 const osc=context.createOscillator(),g=context.createGain();
 osc.type=type;osc.frequency.setValueAtTime(freq,at);
 if(glide)osc.frequency.exponentialRampToValueAtTime(glide,at+dur);
 g.gain.setValueAtTime(.0001,at);g.gain.exponentialRampToValueAtTime(gain,at+.012);g.gain.exponentialRampToValueAtTime(.0001,at+dur);
 osc.connect(g);g.connect(context.destination);osc.start(at);osc.stop(at+dur+.03);
}
function makeSound(type){
 if(!context)try{context=new (window.AudioContext||window.webkitAudioContext)();}catch{return;}
 if(!context)return;
 if(context.state==='suspended')context.resume().catch(()=>{});
 try{
  const now=context.currentTime;
  if(type==='tick')tone(330+Math.random()*170,now,.05,'triangle',.032);
  else if(type==='land'){
   tone(215,now,.09,'triangle',.065,150);
   tone(660,now,.11,'sine',.035,430);
  }
  else if(type==='win'){
   [523.25,659.25,783.99].forEach((f,i)=>tone(f,now+i*.085,.26,'sine',.065));
   tone(1567.98,now+.28,.32,'sine',.04);
  }
 }catch{/* Sound is an optional enhancement, never a dependency. */}
}
const soundKey='hsb-draw-sound-optin';
function soundEnabled(){try{return localStorage.getItem(soundKey)!=='no';}catch{return true;}}
function rememberSound(next){try{localStorage.setItem(soundKey,next?'yes':'no');}catch{}}

/* Reel motion: while the pair is being locked, only the centre symbol cycles. Once
   locked, a real strip of values runs via WAAPI with an ease-out brake and lands on
   the exact committed value. */
const CELLS=5,CENTER=2,DUR=[1350,2050,2800];

/**
 * @param {Object} options
 * @param {() => Promise<{id:string,lecture:number,topic?:string}>} options.lock
 * @param {() => Promise<void>} options.finish
 * @returns {Promise<boolean>} True when locked and visually revealed.
 */
export async function casinoDraw({studentName='',studentId='',slot=1,lock,finish,course={id:'ORAL EXAM',title:'Không gian thi vấn đáp',topics:SCENES},headless=false}){
 const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false;
 const sceneNames=(course.topics||SCENES).map((t,i)=>String(t).split(/[ &,/-]/)[0].toUpperCase().slice(0,10)||`TOPIC${i+1}`);
 const cycles=[Array.from({length:sceneNames.length},(_,i)=>pad(i+1)),sceneNames,['Q01','Q17','Q32','Q46','Q68','Q91','Q112','Q208','Q319','Q497']];
 const overlay=document.createElement('div');overlay.className='c9-overlay m-panel m-stage-frame';overlay.dataset.phase='locking';overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');overlay.setAttribute('aria-label',tr('Rút câu hỏi ngẫu nhiên'));
 overlay.innerHTML=`<div class="c9-ambience" aria-hidden="true"><span></span><span></span><span></span></div><div class="c9-confetti" aria-hidden="true"></div><div class="m-speedlines" aria-hidden="true"></div><div class="c9-stage">
  <div class="c9-stage-top"><div class="c9-stage-identity"><img class="c9-stage-diamond" src="assets/brand-mark-reverse.svg" width="34" height="34" alt=""><span>${esc(course.id)} <small>${tr('KỲ THI VẤN ĐÁP / BÀN RÚT ĐỀ')}</small></span></div>
    <div class="c9-stage-controls"><button type="button" class="c9-sound" aria-pressed="${soundEnabled()}" aria-label="${tr('Bật hoặc tắt âm thanh')}">${soundEnabled()?tr('♪ ÂM THANH BẬT'):tr('♪ ÂM THANH TẮT')}</button><button type="button" class="c9-skip" aria-label="${tr('Bỏ qua hiệu ứng rút câu')}">${tr('BỎ QUA HIỆU ỨNG ↗')}</button></div></div>
  <div class="c9-stage-intro"><h1>${slot===2?tr('<em>MỞ</em> CÂU HAI'):tr('RÚT <em>ĐỀ</em>')}</h1><p class="c9-student-label">${esc(studentName)} <span>· ${esc(studentId)}</span></p></div>
  <div class="c9-slot" role="img" aria-label="${tr('Ba ô quay bài học, chủ đề và mã câu hỏi')}">
    <div class="c9-finale-ring" aria-hidden="true"></div>
    <div class="c9-slot-cap"><span aria-hidden="true">✶</span><span>${esc(course.title.toUpperCase())}</span><span aria-hidden="true">✶</span></div>
    <div class="c9-slot-reels"><div class="c9-reel"><span class="c9-reel-label">${tr('BÀI HỌC')}</span><div class="c9-reel-window" data-reel="0"><div class="c9-reel-strip">${'<span class="c9-reel-symbol">?</span>'.repeat(CELLS)}</div></div><small>01—${pad(course.topics?.length||1)}</small></div>
      <div class="c9-reel"><span class="c9-reel-label">${tr('CHỦ ĐỀ')}</span><div class="c9-reel-window" data-reel="1"><div class="c9-reel-strip">${'<span class="c9-reel-symbol">?</span>'.repeat(CELLS)}</div></div><small>${tr('CHỜ XÁC NHẬN')}</small></div>
      <div class="c9-reel"><span class="c9-reel-label">${tr('MÃ CÂU')}</span><div class="c9-reel-window" data-reel="2"><div class="c9-reel-strip">${'<span class="c9-reel-symbol">?</span>'.repeat(CELLS)}</div></div><small>${tr('MÃ ĐỀ')}</small></div></div>
    <div class="c9-slot-under"><div class="c9-bulbs" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div><div class="c9-slot-indicator" data-roll-status aria-live="polite">${tr('ĐANG KHÓA CẶP CÂU HỎI…')}</div><div class="c9-bulbs" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div></div>
  </div>
  <div class="c9-result"><div class="c9-ticket-stub" aria-hidden="true"><span>${tr('CÂU')}</span><b>${pad(slot)}</b><span>${tr('LƯỢT THI')}</span></div><div class="c9-ticket-content" aria-live="polite"><span class="c9-ticket-heading">${tr('Câu hỏi dành cho bạn')}</span><div class="c9-ticket-topic-badge" data-roll-badge></div><strong data-roll-title>${tr('Đang chuẩn bị rút đề')}</strong><p data-roll-description>${slot===2?tr('Câu thứ hai đã được gán cùng câu thứ nhất. Đây là thao tác mở niêm phong, không phải rút mới.'):tr('Hai câu được khóa trước khi các trục bắt đầu quay.')}</p></div><div class="c9-ticket-footer"><span class="c9-ticket-owner"><small>${tr('ĐẾN LƯỢT BẠN')}</small>${esc(studentName||studentId||tr('Tự tin trình bày'))}</span><button type="button" class="c9-continue" hidden>${tr('Vào câu hỏi')} <span aria-hidden="true">→</span></button></div></div>
  <div class="c9-stage-footer"><span><i></i> ${tr('CẶP CÂU CHỈ ĐƯỢC RÚT MỘT LẦN')}</span><span>${tr('KHÔNG RÚT LẠI · KHÔNG HIỂN THỊ ĐÁP ÁN')}</span></div>
 </div>`;
 if(headless){
  const assigned=await lock();
  if(!assigned?.id||!Number.isInteger(assigned.lecture))throw new Error(tr('Hệ thống chưa xác nhận cặp câu hỏi.'));
  await finish();
  return true;
 }
 const previousFocus=document.activeElement;
 document.body.append(overlay);document.body.classList.add('c9-lock-body');
 const background=[...document.body.children].filter(el=>el!==overlay&&!el.inert);background.forEach(el=>el.inert=true);
 const strips=[...overlay.querySelectorAll('.c9-reel-strip')];
 const cells=strips.map(s=>[...s.children]);
 const windows=[...overlay.querySelectorAll('.c9-reel-window')];
 const reels=[...overlay.querySelectorAll('.c9-reel')];
 const status=overlay.querySelector('[data-roll-status]');
 const title=overlay.querySelector('[data-roll-title]');
 const desc=overlay.querySelector('[data-roll-description]');

 let skip=false,raf=0,locked=false,done=false,success=false,resolveEnd,spinRes=null,releaseHold=null,releaseReveal=null,burstLaunched=false,lastTs=0,lastTick=0,t0=0,watchdog=0;
 // One locally owned timer; skip resolves it immediately, including an error hold.
 const hold=ms=>new Promise(resolve=>{
  if(skip){resolve();return;}
  const release=()=>{clearTimeout(timer);if(releaseHold===release)releaseHold=null;resolve();};
  const timer=setTimeout(release,ms);releaseHold=release;
 });
 const heights=[0,0,0];
 const state=cycles.map(cycle=>({cycle,landed:false,targetIndex:CELLS-1}));
 const anims=[null,null,null];
 const finished=new Promise(r=>resolveEnd=r);
 const skipButton=overlay.querySelector('.c9-skip');
 const soundButton=overlay.querySelector('.c9-sound');
 const continueButton=overlay.querySelector('.c9-continue');
 function openQuestion(){if(!releaseReveal)return;continueButton.disabled=true;const release=releaseReveal;releaseReveal=null;release();}
 function toggleSound(){const next=!soundEnabled();rememberSound(next);soundButton.setAttribute('aria-pressed',String(next));soundButton.textContent=next?tr('♪ ÂM THANH BẬT'):tr('♪ ÂM THANH TẮT');if(next)makeSound('tick');}
 function skipEffects(){
  skip=true;overlay.dataset.effects='skipped';skipButton.textContent=tr('ĐANG TUA NHANH…');
  releaseHold?.();openQuestion();if(raf)cancelAnimationFrame(raf);raf=0;
  // A pending transaction is never bypassed. Only a committed result can land.
  if(locked)state.forEach((st,i)=>land(i));
 }
 const onKey=e=>{
  if(e.key==='Escape'){e.preventDefault();skipEffects();}
  if(e.key==='Tab'){const controls=[soundButton,skipButton,continueButton].filter(b=>!b.hidden&&!b.disabled&&b.getClientRects().length);const index=controls.indexOf(document.activeElement);e.preventDefault();controls[(index+(e.shiftKey?-1:1)+controls.length)%controls.length].focus();}
 };
 function stop(){clearTimeout(watchdog);anims.forEach(a=>a?.cancel());if(raf)cancelAnimationFrame(raf);raf=0;releaseHold?.();window.removeEventListener('keydown',onKey);soundButton.removeEventListener('click',toggleSound);skipButton.removeEventListener('click',skipEffects);continueButton.removeEventListener('click',openQuestion);releaseReveal=null;document.body.classList.remove('c9-lock-body');overlay.remove();background.forEach(el=>el.inert=false);if(previousFocus?.isConnected)previousFocus.focus({preventScroll:true});else document.querySelector('#content')?.focus({preventScroll:true});resolveEnd();}
 soundButton.addEventListener('click',toggleSound);
 skipButton.addEventListener('click',skipEffects);
 continueButton.addEventListener('click',openQuestion);
 window.addEventListener('keydown',onKey);
 skipButton.focus({preventScroll:true});
 let _mctx=null;
 const fitReels=()=>{
  reels.forEach(reel=>{
   reel.classList.remove('is-fit-sm','is-fit-xs');
   const win=reel.querySelector('.c9-reel-window'),t=reel.querySelector('.c9-reel-symbol.is-target')||reel.querySelector('.c9-reel-symbol');
   if(!win||!t)return;
   const cs=getComputedStyle(t),base=parseFloat(cs.fontSize)||30;
   let w=t.textContent.length*base*0.6;
   try{_mctx||=document.createElement('canvas').getContext('2d');if(_mctx){_mctx.font=cs.fontWeight+' '+base+'px '+cs.fontFamily;w=_mctx.measureText(t.textContent).width;}}catch{}
   const avail=win.clientWidth-24;
   if(w>avail)reel.classList.add(w*0.62>avail?'is-fit-xs':'is-fit-sm');
  });
 };
 function land(i){
  const st=state[i];if(st.landed)return;st.landed=true;
  const endY=-st.targetIndex*heights[i];
  strips[i].style.transform=`translateY(${endY}px)`;
  anims[i]?.cancel();anims[i]=null;
  cells[i][st.targetIndex].textContent=values[i];
  cells[i][st.targetIndex].classList.add('is-target');
  windows[i].classList.remove('is-spinning');windows[i].classList.add('has-landed');
  reels[i].classList.add('is-confirmed');reels[i].querySelector('small').textContent=tr('ĐÃ XÁC NHẬN');
  status.textContent=trf('ĐÃ CHỐT {what} · {value}',{what:[tr('BÀI HỌC'),tr('CHỦ ĐỀ'),tr('MÃ CÂU')][i],value:values[i]});
  if(i===1){overlay.dataset.finale='waiting';title.textContent=tr('Còn một nhịp nữa…');}
  if(i===2)overlay.dataset.finale='landed';
  if(soundEnabled())makeSound(i===2?'win':'land');
  if(state.every(s=>s.landed)){if(raf)cancelAnimationFrame(raf);raf=0;fitReels();const r=spinRes;spinRes=null;if(r)r();}
 }
 const confettiHost=overlay.querySelector('.c9-confetti');
 function celebrate(){
  if(burstLaunched||skip||reduced||overlay.dataset.phase!=='revealed')return;
  burstLaunched=true;
  // Restrained paper flecks in shu vermilion, kin gold, ai indigo and matcha — no neon.
  const paperColors=['#E63946','#F0B429','#111114','#3B82F6','#FFFDF8'];
  for(let i=0;i<36;i++){
   const particle=document.createElement('i');
   particle.className='c9-confetti-particle'+(i%3===0?' is-ribbon':'');
   particle.setAttribute('aria-hidden','true');
   const side=i%2?-1:1,ang=(Math.PI*2*i)/18;
   let vars;
   if(i<24){
    vars={'--origin-x':side===1?'3%':'97%','--origin-y':`${50+i%5*4}%`,'--dx':`${side*(10+i%5*5)}vw`,'--dy':`${-110-i%7*22}px`,'--fall':`${120+i%5*26}px`,'--turn':`${side*(140+i*29)}deg`,'--delay':`${i%6*30}ms`};
   }else{
    vars={'--origin-x':'50%','--origin-y':'42%','--dx':`${(Math.cos(ang)*12).toFixed(1)}vw`,'--dy':`${(-150-(i%4)*30).toFixed(0)}px`,'--fall':`${130+(i%5)*22}px`,'--turn':`${Math.round((i%2?1:-1)*(180+i*23))}deg`,'--delay':`${(i%6)*25}ms`};
   }
   vars['--particle-color']=paperColors[i%paperColors.length];
   for(const [key,value] of Object.entries(vars))particle.style.setProperty(key,value);
   confettiHost.append(particle);
  }
 }
 function buildTracks(){
  cycles.forEach((cycle,i)=>{
   const count=34+i*10,targetIndex=count-1;state[i].targetIndex=targetIndex;
   strips[i].innerHTML=Array.from({length:count},(_,k)=>`<span class="c9-reel-symbol${k===targetIndex?' is-target':''}">${esc(k===targetIndex?values[i]:cycle[k%cycle.length])}</span>`).join('');
   cells[i]=[...strips[i].children];
   heights[i]=strips[i].children[0]?.getBoundingClientRect().height||120;
   strips[i].style.transform='translateY(0px)';
  });
  fitReels();
 }
 function frame(ts){
  // Pre-lock preview: only swap the centre symbol; the strip never leaves its
  // resting CSS offset, so glyphs can never bleed outside the window.
  let alive=!locked;
  for(let i=0;i<3&&!locked;i++){
   const st=state[i],L=st.cycle.length;
   const idx=Math.floor((ts/95+i*3))%L;
   cells[i][CENTER].textContent=st.cycle[idx];
  }
  if(locked){raf=0;return;}
  if(ts-lastTick>105&&soundEnabled()){makeSound('tick');lastTick=ts;}
  if(alive)raf=requestAnimationFrame(frame);
 }
 let values=['?','?','?'];
 if(!reduced)raf=requestAnimationFrame(frame);
 /* Background-tab safety: land on wall-clock time even if rAF is throttled. */
 const armWatchdog=()=>{clearTimeout(watchdog);watchdog=0;watchdog=setTimeout(()=>{if(!locked||state.every(st=>st.landed))return;const last=Math.max(...DUR);if(performance.now()-t0>=last+350){state.forEach((st,i)=>land(i));}else armWatchdog();},300);};
 try{
  const assigned=await lock(); // CRITICAL: persist both questions BEFORE the animation begins.
  if(!assigned?.id||!Number.isInteger(assigned.lecture))throw new Error(tr('Hệ thống chưa xác nhận cặp câu hỏi.'));
  success=true;locked=true;
  values=[pad(assigned.lecture),sceneNames[(assigned.lecture-1)%sceneNames.length],String(assigned.id)];
  overlay.dataset.phase='spinning';status.textContent=tr('CÁC TRỤC ĐANG QUAY');title.textContent=tr('Đang công bố câu hỏi');
  desc.textContent=slot===2?tr('Câu hỏi này đã được khóa từ lần rút đầu tiên.'):tr('Kết quả đã được hệ thống thi khóa từ trước khi hiệu ứng bắt đầu.');
  if(raf)cancelAnimationFrame(raf);raf=0;
  buildTracks();
  if(reduced||skip){
   state.forEach((st,i)=>land(i));
  }else{
   windows.forEach(w=>w.classList.add('is-spinning'));
   t0=performance.now();
   armWatchdog();
   const easings=['cubic-bezier(0.1,0.78,0.14,1)','cubic-bezier(0.1,0.8,0.14,1)','cubic-bezier(0.1,0.82,0.14,1.035)'];
   const spinPromise=new Promise(res=>{spinRes=res;});
   strips.forEach((strip,i)=>{
    const endY=-state[i].targetIndex*heights[i];
    const a=strip.animate([{transform:'translateY(0px)'},{transform:`translateY(${endY}px)`}],{duration:DUR[i],easing:easings[i],fill:'forwards'});
    anims[i]=a;a.onfinish=()=>land(i);
   });
   await spinPromise;
  }
  overlay.dataset.phase='revealed';status.textContent=trf('CÂU {n} · ĐÃ XÁC NHẬN',{n:pad(slot)});

  const badge=overlay.querySelector('[data-roll-badge]');
  if(badge&&assigned?.lecture)badge.innerHTML=topicIconSVG(assigned.lecture);
  title.textContent=values[2];
  if(assigned.prompt){
    desc.innerHTML=`<div class="c9-revealed-prompt">${assigned.case_intro?`<p class="c9-revealed-case">${tr('<strong>Tình huống:</strong>')} ${esc(assigned.case_intro)}</p>`:''}${tr('<strong>Câu hỏi:</strong>')} ${esc(assigned.prompt)}</div>`;
   }else{
    desc.textContent=slot===2?trf('Bài {n} · Câu thứ hai đã mở niêm phong, không phải rút mới. Chúc bạn tự tin trình bày.',{n:values[0]}):trf('Bài {n} · Câu thứ hai vẫn giữ kín đến khi giảng viên mở. Chúc bạn tự tin trình bày.',{n:values[0]});
   }
  if(!skip){
   celebrate();continueButton.hidden=false;
   await new Promise(resolve=>{releaseReveal=resolve;continueButton.focus({preventScroll:true});});
  }
  await finish();done=true;
 }catch(error){
  if(raf)cancelAnimationFrame(raf);raf=0;continueButton.hidden=true;releaseReveal=null;
  skipButton.focus({preventScroll:true});
  overlay.dataset.phase='failed';status.textContent=tr('KHÔNG THỂ HOÀN TẤT LƯỢT RÚT');title.textContent=tr('Lượt rút đề bị gián đoạn');desc.textContent=`${String(error?.message||error)} ${tr('Kiểm tra trạng thái lượt thi trong phòng thi trước khi tiếp tục.')}`;
  await hold(1100);throw error;
 }finally{stop();}
 await finished;return success&&done;
}
