import * as C from './core.js';
import {mode,read,transact,initialize,channel,storageHealth} from './db.js';
import {xlsxBytes,readXlsxRows} from './xlsx.js';
import {casinoReadyPanel,casinoDraw} from './casino-roll.js';
import {tr,trf,getLang,setLang,nextLang,langCode,langLabel} from './i18n.js';
import {validateVietnamesePayload,installVietnameseBank,updateVietnameseBankContent,VIETNAMESE_BANK_SEED_FLAG,VIETNAMESE_BANK_REVISION_FLAG,LOADED_QUESTIONS_FLAG,isVietnameseSourceQuestion,validateStarterPayload,installStarterBank,purgeUntouchedStarterData,STARTER_BANK_FLAG,STARTER_BANK_KIND} from './course-bank.js';
import {assessmentImportIssues} from './assessment-quality.js';
import {structuredQuestionIssues,autoAcceptStructuredQuestion} from './structured-quality.js';
import {COURSE_ID,currentCourse,listCourses,addCourse,switchCourse,courseUrl,DEFAULT_COURSE,courseTopicsForMode,courseDisplayLabel} from './courses.js';
import {speakQuestion,stopSpeech} from './speech.js';
import {createBackup,verifyBackup,diffBackup,createRollbackSnapshot,backupSummary} from './backup.js';
import {projectorChannelName,projectorStateKey,projectorHref as buildProjectorHref} from './projector-sync.js';
import {WORDMARK} from './wordmark.js';
const COURSE=currentCourse();
const APP_VERSION=(document.querySelector('meta[name="app-version"]')?.content||'').trim()||'unknown';
const COURSE_META=courseDisplayLabel(COURSE,mode);
const TOPICS=courseTopicsForMode(COURSE,mode);
const $=s=>document.querySelector(s), h=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const inlineCode=s=>h(s).replace(/`([^`]+)`/g,'<code>$1</code>');
const evidenceCell=v=>v===null?'<code class="sql-null">NULL</code>':h(v);
const V={home:'T\u1ed5ng quan',bank:'Ng\u00e2n h\u00e0ng c\u00e2u h\u1ecfi',students:'L\u1edbp & sinh vi\u00ean',exam:'Ph\u00f2ng thi',grades:'B\u1ea3ng \u0111i\u1ec3m',backup:'C\u00e0i \u0111\u1eb7t & sao l\u01b0u',save:'L\u01b0u thay \u0111\u1ed5i',close:'\u0110\u00f3ng',cancel:'H\u1ee7y',next:'Ti\u1ebfp',prev:'Tr\u01b0\u1edbc',saved:'\u0110\u00e3 l\u01b0u',question:'C\u00e2u h\u1ecfi',approve:'Duy\u1ec7t c\u00e2u h\u1ecfi',draft:'Ch\u01b0a duy\u1ec7t',approved:'\u0110\u00e3 duy\u1ec7t',archive:'L\u01b0u tr\u1eef',search:'T\u00ecm ki\u1ebfm',all:'T\u1ea5t c\u1ea3',demo:'TH\u1eec NGHI\u1ec6M',real:'D\u1eee LI\u1ec6U TH\u1eacT',start:'B\u1eaft \u0111\u1ea7u',pause:'T\u1ea1m d\u1eebng',resume:'Ti\u1ebfp t\u1ee5c',download:'T\u1ea3i xu\u1ed1ng',pending:'Ch\u01b0a thi',completed:'Ho\u00e0n t\u1ea5t',reason:'L\u00fd do',name:'H\u1ecd t\u00ean',id:'M\u00e3 sinh vi\u00ean',class:'L\u1edbp',total:'T\u1ed5ng \u0111i\u1ec3m',feedback:'Nh\u1eadn x\u00e9t / b\u1eb1ng ch\u1ee9ng tr\u1ea3 l\u1eddi'};
const STATUS={PENDING:V.pending,IN_PROGRESS:'\u0110ang thi',PAUSED:'T\u1ea1m ho\u00e3n',READY:'Ch\u1edd ho\u00e0n t\u1ea5t',COMPLETED:V.completed,ABSENT:'V\u1eafng'};
const BANK_GROUP_KEY='oral-studio-bank-groupby';
function getBankGroupBy(){try{const v=localStorage.getItem(BANK_GROUP_KEY);return ['lecture','topic','all','group'].includes(v)?v:'lecture';}catch{return 'lecture';}}
function setBankGroupBy(v){try{localStorage.setItem(BANK_GROUP_KEY,v);}catch{}}
function resolveViewHash(raw){const k=String(raw||'').replace(/^#/,'').trim().toLowerCase();return ({room:'exam',settings:'backup',questions:'bank',roster:'students'}[k]||k||'home');}
let S=null, view=resolveViewHash(location.hash),busy=false,filter={search:'',lecture:'',group:'',status:'',groupBy:getBankGroupBy(),page:0},studentsSearch='',studentsClass='',studentsStatus='',studentPage=0,examStudentTerm='',gradeSearch='',selected=new Set(),cmdQuery='',cmdActiveIdx=0;
let examId=(localStorage.getItem(`hsb-exam-${COURSE_ID}-${mode}`)||(COURSE_ID==='HSB3102E'?localStorage.getItem(`hsb-exam-${mode}`):null))||'', studentId=(localStorage.getItem(`hsb-student-${COURSE_ID}-${mode}`)||(COURSE_ID==='HSB3102E'?localStorage.getItem(`hsb-student-${mode}`):null))||'', attemptId=(localStorage.getItem(`hsb-attempt-${COURSE_ID}-${mode}`)||(COURSE_ID==='HSB3102E'?localStorage.getItem(`hsb-attempt-${mode}`):null))||'', gradeExam='';
let projectorWindow=null, projectorChannel=null, feedbackTimer=null;
let projectorToken=sessionStorage.getItem(`hsb-projector-${COURSE_ID}-${mode}`)||'';
const app=$('#app'),dialog=$('#dialog');
const THEME_KEY='oral-studio-theme';
function getTheme(){try{const v=localStorage.getItem(THEME_KEY);return v==='dark'||v==='light'?v:(window.matchMedia?.('(prefers-color-scheme: dark)').matches?'dark':'light');}catch{return 'light';}}
function applyTheme(t){const next=t==='dark'?'dark':'light';document.documentElement.dataset.theme=next;try{localStorage.setItem(THEME_KEY,next);}catch{}}
function toggleTheme(){applyTheme(getTheme()==='dark'?'light':'dark');if(S)render();}
try{const savedTheme=localStorage.getItem(THEME_KEY);document.documentElement.dataset.theme=savedTheme||getTheme();}catch{}
window.addEventListener('storage',e=>{if(e.key===THEME_KEY&&(e.newValue==='dark'||e.newValue==='light')){document.documentElement.dataset.theme=e.newValue;if(S)render();}});
let studentSort={col:'id',dir:'ascending'},gradeSort={col:'student',dir:'ascending'};
const viCollator=new Intl.Collator('vi',{numeric:true,sensitivity:'base'});
const iconPaths={
  home:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  bank:'<path d="M4 19.5V4.8A2.8 2.8 0 0 1 6.8 2H20v18H6.8A2.8 2.8 0 0 1 4 17.2"/><path d="M4 17.5a2.8 2.8 0 0 1 2.8-2.8H20"/><path d="M8 7h8M8 10.5h6"/>',
  students:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2"/><path d="M16 5a3 3 0 0 1 0 6M17 14a5 5 0 0 1 4 5v1"/>',
  exam:'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 3.5v-1h6v1M9 9h6M9 13h6M9 17h4"/>',
  grades:'<path d="M4 20V10h4v10M10 20V4h4v16M16 20v-7h4v7M2 20h20"/>',
  backup:'<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M7 3v6h10V3M8 21v-7h8v7"/><path d="M8 5h2"/>',
  menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',
  close:'<path d="M5 5l14 14M19 5L5 19"/>',
  search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  arrow:'<path d="M5 12h14m-6-6 6 6-6 6"/>',
  check:'<path d="m4 12 5 5 11-11"/>',
  timer:'<circle cx="12" cy="13" r="9"/><path d="M12 7v6l4 2M9 2h6"/>',
  shield:'<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/>',
  info:'<circle cx="12" cy="12" r="10"/><path d="M12 11v6M12 7v1"/>',
  desktop:'<rect x="2" y="3" width="20" height="15" rx="2"/><path d="M8 22h8M12 18v4"/>',
  file:'<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h6"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  download:'<path d="M12 3v13m-5-5 5 5 5-5M4 19v2h16v-2"/>',
 play:'<path d="M7 4.5v15l12-7.5-12-7.5Z"/>'
};
Object.assign(iconPaths,{
 home:'<path d="M3 11.5 12 4l9 7.5V21h-6v-6H9v6H3Z"/>',
 exam:'<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5m-5 0h10"/>',
 bank:'<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14c0 4 18 4 18 0V5M3 12c0 4 18 4 18 0"/>',
 grades:'<rect x="5" y="3" width="14" height="19" rx="2"/><path d="M9 3h6v3H9Zm0 8 2 2 4-4M9 17h6"/>',
 analytics:'<path d="M3 21V12h4v9M10 21V6h4v15M17 21V10h4v11M2 22h20"/>',
 help:'<circle cx="12" cy="12" r="9"/><path d="M9.8 9.5a2.5 2.5 0 0 1 4.7 1.2c0 2.4-2.5 2.3-2.5 4M12 18h.01"/>',
 sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2m-7.07-14.93 1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2m-14.93 7.07 1.41-1.41m11.32-11.32 1.41-1.41"/>',
 moon:'<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z"/>'
});
function ico(name){return `<svg class="ui-icon" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">${iconPaths[name]||iconPaths.info}</svg>`;}

function avatar(name){const parts=String(name||'').trim().split(/\s+/).filter(p=>/\p{L}/u.test(p));const letters=(parts.length>1?parts[0][0]+parts.at(-1)[0]:(parts[0]||'').slice(0,2)||'?').toLocaleUpperCase('vi');return `<span class="row-avatar" aria-hidden="true">${h(letters)}</span>`;}

function btn(text,act,extra='',cls='',disabled=false){return `<button class="${cls}" data-act="${act}" ${extra} ${disabled?'disabled':''}>${text}</button>`;}
function tag(text,cls=''){return `<span class="tag ${cls}">${h(text)}</span>`;}
function note(text,cls=''){return `<div class="note ${cls}">${text}</div>`;}
function field(label,input,help=''){const id=/\bid="([^"]+)"/.exec(input)?.[1];const helpId=help&&id?`${id}-help`:'';const control=helpId?input.replace(/^<(input|select|textarea)\b/,`$& aria-describedby="${helpId}"`):input;return `<div class="field"><label${id?` for="${id}"`:''}>${label}</label>${control}${help?`<small class="muted"${helpId?` id="${helpId}"`:''}>${help}</small>`:''}</div>`;}
function input(id,value='',placeholder='',type='text',name=''){return `<input id="${id}" type="${type}" value="${h(value)}" placeholder="${h(placeholder)}"${name?` aria-label="${h(name)}"`:''}${type==='search'?' autocomplete="off"':''}>`;}
function select(id,options,val,name=''){return `<select id="${id}"${name?` aria-label="${h(name)}"`:''}>${options.map(([v,l])=>`<option value="${h(v)}" ${String(v)===String(val)?'selected':''}>${h(l)}</option>`).join('')}</select>`;}
const PAGE_META={home:{},exam:{},bank:{},students:{},grades:{},analytics:{},templates:{},backup:{}};
function pagehead(title,desc,actions=''){
 const key=PAGE_META[view]?view:'home';
 return `<div class="pagehead m-pagehead" data-reveal="head-${key}"><div class="m-pagehead-copy"><h1><span class="m-title-vn">${title}</span></h1><p class="subtitle">${desc}</p></div><div class="btnrow m-pagehead-actions">${actions}</div></div>`;
}
function toast(msg,error=false){
 if(error){const el=$(dialog.open?'#dialog-error':'#error-toast'),text=document.createElement('span'),dismiss=document.createElement('button');text.id=dialog.open?'dialog-error-message':'error-message';text.textContent=msg;dismiss.type='button';dismiss.dataset.act='dismiss-error';dismiss.textContent='Đóng thông báo';el.replaceChildren(text,dismiss);el.classList.add('is-open');return;}
 const el=$('#toast');el.textContent=msg;el.classList.add('is-open');clearTimeout(toast.t);toast.t=setTimeout(()=>el.classList.remove('is-open'),3500);
}
function download(name,content,type='text/plain;charset=utf-8'){const url=URL.createObjectURL(new Blob([content],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),15000);}
function modal(title,body,buttons=[]){dialog.returnFocus=document.activeElement;dialog.innerHTML=`<div class="modalhead"><h2 id="dialog-title">${title}</h2>${btn('&times;','close','aria-label="Đóng hộp thoại"','ghost')}</div><div class="modalbody">${body}<div id="dialog-error" class="error-toast" role="alert"></div></div><div class="modalfoot">${buttons.join('')}${btn(V.close,'close')}</div>`;dialog.showModal();const firstField=dialog.querySelector('.modalbody input:not([type="hidden"]):not([type="checkbox"]):not(:disabled),.modalbody textarea:not(:disabled),.modalbody select:not(:disabled)');if(firstField)setTimeout(()=>{if(dialog.open)firstField.focus({preventScroll:true});},0);}
function classes(){return [...new Set(S.students.map(s=>s.class_name))].sort();}
function currentExam(){return S.exams.find(e=>e.id===examId);}
function currentAttempt(){const a=S.attempts.find(a=>a.id===attemptId);return a?.exam_id===examId&&a?.student_id===studentId?a:S.attempts.filter(a=>a.exam_id===examId&&a.student_id===studentId).sort((a,b)=>b.attempt_no-a.attempt_no)[0];}
function remember(){localStorage.setItem(`hsb-exam-${COURSE_ID}-${mode}`,examId);localStorage.setItem(`hsb-student-${COURSE_ID}-${mode}`,studentId);localStorage.setItem(`hsb-attempt-${COURSE_ID}-${mode}`,attemptId);}
async function refresh(){S=await read();if((!examId||!S.exams.some(e=>e.id===examId))&&S.exams.length)examId=S.exams[0].id;if(studentId&&!S.students.some(s=>s.student_id===studentId))studentId='';render();publish();}
async function write(fn,message=tr(V.saved)){if(busy)return false;busy=true;try{await transact(fn);await refresh();if(message)toast(message);return true;}catch(e){toast(e.message,true);return false;}finally{busy=false;}}
const mobileNavigation=window.matchMedia('(max-width:1040px)');
function setMobileMenu(open){
 const expanded=open&&mobileNavigation.matches;
 document.body.classList.toggle('menu-open',expanded);
 for(const el of [$('#content'),$('.topbar'),$('.skip-link')])if(el)el.inert=expanded;
 for(const el of [$('.topbar .mobile-menu'),$('.sidebar .mobile-menu')]){
   el?.setAttribute('aria-controls','navigation');
   el?.setAttribute('aria-expanded',String(expanded));
  }
 if(expanded)$('.sidebar .v12-nav-close')?.focus();
 else if(mobileNavigation.matches)$('.topbar .mobile-menu')?.focus();
}
mobileNavigation.addEventListener('change',()=>setMobileMenu(false));
$('.skip-link').addEventListener('click',e=>{e.preventDefault();$('#content')?.focus();$('#content')?.scrollIntoView({block:'start'});});
function navigate(v){stopSpeech();setMobileMenu(false);view=v;location.hash=v;render();$('#content')?.focus();}
const GUIDE_STEPS=[
 [tr('Chuẩn bị lớp'),tr('Nạp câu hỏi trong Ngân hàng. Vào Lớp & sinh viên để nhập danh sách và tạo đợt thi.')],
 [tr('Quay thử'),tr('Chọn Quay dùng thử để luyện với dữ liệu mẫu. Trong màn quay, nhấn Space để rút câu và Esc để dừng hiệu ứng.')],
 [tr('Trình chiếu'),tr('Chọn Mở màn chiếu rồi kéo cửa sổ mới sang màn hình thứ hai. Giữ hai cửa sổ trong cùng trình duyệt và hồ sơ.')],
 [tr('Thi và chấm điểm'),tr('Vào Phòng thi, chọn sinh viên và rút cặp câu hỏi. Chấm từng câu trên thang 5 hoặc chấm gộp trên thang 10.')],
 [tr('Lưu kết quả'),tr('Chốt điểm, xuất Bảng điểm rồi tải bản sao JSON trong Cài đặt & sao lưu.')]
];
/* Cover artwork is cut from the print sheet at native size; the -hd file is the same picture at 1.5x. */
function coverPicture(name,width,height,alt){
 return `<img src="assets/cover-${name}.webp" srcset="assets/cover-${name}.webp 1x, assets/cover-${name}-hd.webp 1.5x" width="${width}" height="${height}" alt="${h(alt)}" decoding="async">`;
}
function renderCover(){
 document.title=`Oral Exam Studio | ${tr('Bàn thi vấn đáp')}`;
 const studio=courseUrl(COURSE_ID,{page:'studio.html'});
 const roulette=courseUrl(COURSE_ID,{page:'roulette.html'});
 const demo=courseUrl(COURSE_ID,{demo:true,page:'studio.html'});
 const studioBase=studio.split('#')[0];
 const dark=getTheme()==='dark';
 const themeLabel=dark?tr('Chuyển sang giao diện sáng'):tr('Chuyển sang giao diện tối');
 const entries=[
  ['bank',tr('Ngân hàng câu hỏi'),tr('Soạn và duyệt câu hỏi theo bài giảng. Nhập từ CSV, Excel hoặc JSON.'),'bank',378,176],
  ['exam',tr('Phòng thi'),tr('Rút cặp câu cho từng sinh viên, bấm giờ và chấm điểm ngay tại chỗ.'),'exam',348,178],
  ['grades',tr('Bảng điểm'),tr('Chốt điểm, xuất CSV hoặc Excel và xem cả lớp trong một bảng.'),'grades',328,191]
 ];
 const feats=[
  ['bank',tr('Ngân hàng câu hỏi'),tr('Nhập từ CSV, Excel hoặc JSON, phân nhóm theo bài giảng và duyệt câu đạt chuẩn trước khi dùng.')],
  ['play',tr('Rút câu không lặp'),tr('Mỗi vòng quay đi qua hết ngân hàng rồi mới xáo lại. Quay từng câu hoặc rút nguyên cặp cho phòng thi.')],
  ['timer',tr('Bấm giờ và chấm điểm'),tr('Chấm từng câu trên thang 5 hoặc chấm gộp trên thang 10, với đồng hồ chạy ngay trong phòng thi.')],
  ['desktop',tr('Máy chiếu riêng'),tr('Mở màn chiếu lên màn hình thứ hai để sinh viên đọc câu hỏi rõ ràng từ xa.')],
  ['grades',tr('Bảng điểm và phân tích'),tr('Xuất bảng điểm, xem phân bố điểm và độ phủ ngân hàng theo từng bài giảng.')],
  ['shield',tr('Riêng tư và offline'),tr('Dữ liệu nằm trong trình duyệt này. Dùng được khi mất mạng, sao lưu và khôi phục bằng một file JSON.')]
 ];
 app.innerHTML=`<main id="content" class="cover" tabindex="-1">
 <header class="cover-bar">
  <div class="cover-brand"><img class="cover-logo" src="icon.svg" width="40" height="40" alt=""><span class="cover-brand-name">Oral Exam Studio</span></div>
  <nav class="cover-nav" aria-label="${tr('Nội dung trang')}">${[['about',tr('Giới thiệu')],['features',tr('Tính năng')],['guide',tr('Hướng dẫn')]].map(([act,label])=>`<button type="button" data-act="${act}">${label}</button>`).join('')}</nav>
  <div class="cover-bar-actions"><button type="button" class="cover-theme" data-act="theme" aria-pressed="${dark}" aria-label="${themeLabel}" title="${themeLabel}">${ico(dark?'sun':'moon')}</button><button type="button" class="cover-theme cover-lang" data-act="lang" aria-label="${tr('Ngôn ngữ hiển thị')}: ${langLabel()}" title="${tr('Ngôn ngữ hiển thị')}: ${langLabel()}">${langCode()}</button><a class="cover-btn cover-btn-quiet" href="${h(demo)}">${tr('Dùng thử')}</a></div>
 </header>
 <section class="cover-hero" aria-labelledby="cover-title">
  <div class="cover-hero-copy">
   <p class="cover-kicker"><span>${tr('Studio thi vấn đáp')}</span><span lang="ja" aria-hidden="true">口頭試問</span></p>
   <h1 class="cover-title" id="cover-title">${WORDMARK}<span class="sr-only">Oral Exam Studio</span></h1>
   <p class="cover-lede">${tr('Không gian thi vấn đáp cho giảng viên')}</p>
   <p class="cover-sub">${tr('Soạn ngân hàng câu hỏi, rút đề cho từng sinh viên và chấm điểm trong một chỗ. Mọi thứ nằm ngay trên trình duyệt này.')}</p>
   <div class="cover-actions"><a class="cover-btn primary" href="${h(studio)}">${tr('Mở Studio')} ${ico('arrow')}</a><a class="cover-btn" href="${h(roulette)}">${tr('Quay câu hỏi')}</a></div>
   <ul class="cover-facts">${[['shield',tr('Dữ liệu không rời khỏi máy của bạn')],['download',tr('Sao lưu và khôi phục bằng một file JSON')],['check',tr('Dùng được khi không có mạng')]].map(([icon,text])=>`<li>${ico(icon)}${text}</li>`).join('')}</ul>
  </div>
  <figure class="cover-art">${coverPicture('hero',987,654,tr('Manga: một sinh viên giơ tay phát biểu trong lớp, giảng viên mỉm cười ghi sổ và một chú nhím kêu lên ngạc nhiên.'))}
   <figcaption lang="ja" aria-hidden="true">口頭試問のためのスタジオ</figcaption></figure>
 </section>
 <section class="cover-section" id="cover-contents" tabindex="-1" aria-labelledby="cover-contents-title">
  <header class="cover-section-head"><p class="cover-eyebrow">${tr('Mục lục')} <span lang="ja" aria-hidden="true">コンテンツ</span></p><h2 id="cover-contents-title">${tr('Vào thẳng công việc bạn cần')}</h2></header>
  <div class="cover-toc">${entries.map(([view,title,text,art,width,height],i)=>`<a class="cover-card" href="${h(studioBase)}#${view}">
   <span class="cover-card-art">${coverPicture(art,width,height,'')}</span>
   <span class="cover-card-no">0${i+1}</span><span class="cover-card-title">${tr(title)}</span><span class="cover-card-text">${tr(text)}</span>
   <span class="cover-card-more">${trf('Mở {what}',{what:tr(title).toLowerCase()})} ${ico('arrow')}</span></a>`).join('')}</div>
 </section>
 <section class="cover-section" id="cover-features" tabindex="-1" aria-labelledby="cover-features-title">
  <header class="cover-section-head"><p class="cover-eyebrow">${tr('Tính năng')} <span lang="ja" aria-hidden="true">機能</span></p><h2 id="cover-features-title">${tr('Một chỗ cho cả buổi thi vấn đáp')}</h2></header>
  <ul class="cover-feats">${feats.map(([icon,title,text])=>`<li>${ico(icon)}<h3>${tr(title)}</h3><p>${tr(text)}</p></li>`).join('')}</ul>
 </section>
 <section class="cover-section" id="cover-guide" tabindex="-1" aria-labelledby="cover-guide-title">
  <header class="cover-section-head"><p class="cover-eyebrow">${tr('Hướng dẫn')} <span lang="ja" aria-hidden="true">使い方</span></p><h2 id="cover-guide-title">${tr('Năm bước từ câu hỏi đến bảng điểm')}</h2></header>
  <div class="cover-guide">
   <ol class="cover-steps">${GUIDE_STEPS.map(([title,detail],i)=>`<li><b>${String(i+1).padStart(2,'0')}</b><div><h3>${tr(title)}</h3><p>${tr(detail)}</p></div></li>`).join('')}</ol>
   <div class="cover-guide-aside">
    <div class="cover-panel cover-panel-hedgehog" role="img" aria-label="${tr('Nhím đội băng đô nghiêm túc viết bài bên chồng sách.')}"></div>
    <div class="cover-panel cover-panel-lot" role="img" aria-label="${tr('Một bàn tay rút tấm thăm từ hộp.')}"></div>
    <button type="button" class="cover-btn" data-act="help">${tr('Mở hướng dẫn đầy đủ')} ${ico('arrow')}</button>
   </div>
  </div>
 </section>
 <section class="cover-section" id="cover-about" tabindex="-1" aria-labelledby="cover-about-title">
  <div class="cover-about">
   <div class="cover-about-copy"><p class="cover-eyebrow">${tr('Giới thiệu')} <span lang="ja" aria-hidden="true">このスタジオについて</span></p><h2 id="cover-about-title">${tr('Một studio nhỏ, chạy ngay trên máy của bạn')}</h2>
    <p>${tr('Oral Exam Studio giúp giảng viên chuẩn bị câu hỏi, tổ chức thi vấn đáp và chấm điểm. Không cần cài đặt, không cần tài khoản: mở trình duyệt là vào việc.')}</p>
    <p>${tr('Câu hỏi, danh sách lớp và điểm số được lưu ngay trong trình duyệt này. Không có máy chủ nhận dữ liệu của bạn, và một bản sao JSON là đủ để mang cả học phần sang máy khác.')}</p></div>
   <dl class="cover-stats">
    <div><dt>0</dt><dd>${tr('máy chủ. Dữ liệu chỉ nằm trong trình duyệt của bạn.')}</dd></div>
    <div><dt>1</dt><dd>${tr('file JSON để sao lưu và khôi phục cả học phần.')}</dd></div>
    <div><dt>100%</dt><dd>${tr('chức năng vẫn chạy khi không có mạng.')}</dd></div>
   </dl>
  </div>
  <div class="cover-band"><div><h2>${tr('Sẵn sàng tổ chức buổi thi đầu tiên?')}</h2><p>${tr('Mở Studio với dữ liệu của bạn, hoặc dùng thử với dữ liệu mẫu tách biệt.')}</p></div>
   <div class="cover-actions"><a class="cover-btn primary" href="${h(studio)}">${tr('Mở Studio')} ${ico('arrow')}</a><a class="cover-btn" href="${h(demo)}">${tr('Dùng thử')}</a></div></div>
 </section>
 <footer class="cover-foot">
  <div class="cover-foot-brand"><img class="cover-logo" src="icon.svg" width="28" height="28" alt=""><span>Oral Exam Studio${APP_VERSION==='unknown'?'':` · v${h(APP_VERSION)}`}</span></div>
  <p>${tr('Dữ liệu của bạn ở lại trong trình duyệt này. Không máy chủ, không tài khoản.')}</p>
  <nav aria-label="${tr('Liên kết')}">${[['Studio',studio],[tr('Quay câu hỏi'),roulette],[tr('Dùng thử'),demo]].map(([label,url])=>`<a href="${h(url)}">${label}</a>`).join('')}</nav>
 </footer>
 </main>`;
}
function render(){
 const active=document.activeElement,focusId=active?.id,selection=active?.selectionStart;
 const pendingComment=focusId==='feedback'?{assignment:active.dataset.assignment,value:active.value}:null;
 const nav=[['home',tr('Tổng quan'),'home'],['exam',tr('Phòng thi'),'exam'],['bank',tr('Ngân hàng'),'bank'],['students',tr('Lớp & sinh viên'),'students'],['grades',tr('Bảng điểm'),'grades'],['analytics',tr('Phân tích'),'analytics'],['templates',tr('Biểu mẫu'),'download'],['backup',tr('Cài đặt & sao lưu'),'backup']];
 if(!nav.some(x=>x[0]===view))view='home';
 if(!location.hash&&mode==='real'&&!/studio\.html$/i.test(location.pathname)&&!new URLSearchParams(location.search).has('course')){
  document.body.dataset.page='cover';
  renderCover();return;
 }
 document.body.dataset.page=view;
 const e=currentExam();
 const courseSwitch=`<div class="v11-course-switch"><label for="course-picker">${tr('Học phần')}</label><select id="course-picker" aria-label="${tr('Học phần đang mở')}">${listCourses().map(c=>`<option value="${h(c.id)}" ${c.id===COURSE_ID?'selected':''}>${h(courseDisplayLabel(c,mode).option)}</option>`).join('')}</select><button type="button" data-act="new-course" title="${tr('Thêm học phần')}">+ ${tr('Học phần')}</button></div>`;
 const brand=`<div class="v6-brand"><img class="v7-brand-symbol" src="icon.svg" width="26" height="26" alt=""><div class="v6-brand-text"><strong>Oral Exam Studio</strong></div></div>`;
 const navTitle=nav.find(x=>x[0]===view)?.[1]||tr('Tổng quan');
 app.innerHTML=`<div class="mobile-overlay" data-act="toggle-menu" aria-hidden="true"></div>
 <header class="masthead">
  <div class="topbar">
   <div class="v6-top-context"><button class="ghost mobile-menu" data-act="toggle-menu" aria-label="${tr('Mở điều hướng')}" aria-controls="navigation" aria-expanded="${document.body.classList.contains('menu-open')}">${ico('menu')}</button>${brand}${courseSwitch}<span class="v6-top-crumb"><span>${h(COURSE_META.label)}</span><span class="v6-sep">/</span><strong>${h(navTitle)}</strong></span></div>
   <div class="v6-top-actions"><button class="v6-search-action" title="${tr('Tìm nhanh')} Ctrl+K" data-act="commands">${ico('search')}<span>${tr('Tìm nhanh')}</span><kbd>Ctrl K</kbd></button><span class="v6-top-session">${h(e?.name||tr('Chưa chọn đợt thi'))}</span>${btn(mode==='demo'?tr('Thoát dùng thử'):tr('Dùng thử'),'mode',`title="${mode==='demo'?tr('Quay lại dữ liệu thật của Studio'):tr('Chuyển Studio sang không gian dùng thử tách biệt')}"`,'v6-mode-switch'+(mode==='demo'?' is-demo':''))}<button type="button" class="sa-top-icon" data-act="projector" aria-label="${tr('Mở màn chiếu sinh viên')}" title="${trf('Mở màn chiếu sinh viên {what}',{what:'(Màn 2)'})}">${ico('desktop')}</button><button type="button" class="sa-top-icon" data-act="lang" aria-label="${tr('Ngôn ngữ hiển thị')}: ${langLabel()}" title="${tr('Ngôn ngữ hiển thị')}: ${langLabel()}">${langCode()}</button><button type="button" class="v6-theme-toggle sa-top-icon" data-act="theme" aria-pressed="${getTheme()==='dark'}" aria-label="${getTheme()==='dark'?tr('Chuyển sang giao diện sáng'):tr('Chuyển sang giao diện tối')}" title="${getTheme()==='dark'?tr('Chuyển sang giao diện sáng'):tr('Chuyển sang giao diện tối')}">${ico(getTheme()==='dark'?'sun':'moon')}</button><span class="v6-user sa-top-avatar" title="${tr('Giảng viên')}">GV</span></div>
  </div>
  <aside class="sidebar" id="navigation" aria-label="Điều hướng chính">
   <button class="mobile-menu v12-nav-close" data-act="toggle-menu" aria-label="${tr('Đóng điều hướng')}" aria-controls="navigation" aria-expanded="${document.body.classList.contains('menu-open')&&mobileNavigation.matches}">${tr('Đóng điều hướng')} ×</button>
   <nav aria-label="${tr('Điều hướng chính')}">${nav.map(([v,t,icon])=>`<button class="navbtn ${view===v?'active':''}" data-act="nav" data-view="${v}" ${view===v?'aria-current="page"':''}>${ico(icon)}<span>${t}</span></button>`).join('')}</nav>
   <div class="v4-nav-extras"><button data-act="goto-roulette" title="${tr('Mở màn quay câu hỏi nhanh')}">${ico('exam')}<span>${tr('Quay câu hỏi')}</span></button><button data-act="goto-roulette-demo" title="${tr('Quay thử câu hỏi với dữ liệu mẫu tách biệt')}">${ico('play')}<span>${tr('Quay dùng thử')}</span></button><button data-act="projector" title="${tr('Mở màn chiếu cho sinh viên')}">${ico('desktop')}<span>${tr('Mở màn chiếu')}</span></button><button data-act="help">${ico('help')}<span>${tr('Hướng dẫn')}</span></button></div>
   <div class="sa-quick-row"><button type="button" class="sa-quick-create" data-act="nav" data-view="exam">${ico('plus')}<span>${tr('Mở phòng thi')}</span></button><button type="button" class="sa-quick-icon" data-act="goto-roulette" title="${tr('Quay câu hỏi nhanh')}" aria-label="${tr('Quay câu hỏi nhanh')}">${ico('timer')}</button></div>

   <div class="side-bottom v6-course-foot"><div class="sa-side-card"><span class="v6-course-label">${ico('shield')} Dữ liệu cục bộ</span><p>Lưu trên trình duyệt này. Xuất bản sao sau mỗi buổi thi.</p></div><div class="sa-user-row"><span class="v6-user" aria-hidden="true">GV</span><div class="sa-user-meta"><strong>Giảng viên</strong><small>${mode==='demo'?'Chế độ dùng thử':h(COURSE_META.label)}</small></div></div></div>
  </aside>
 </header>
 <main class="main" id="content" tabindex="-1">${updateNoticeHTML()}${({home:homeView,bank:bankView,students:studentsView,exam:examView,grades:gradesView,analytics:analyticsView,backup:backupView,templates:templatesView}[view])()}</main>`;
 app.querySelectorAll('[data-meter]').forEach(el=>el.classList.add(`mtr-${Math.max(0,Math.min(100,Math.round(Number(el.dataset.meter)||0)))}`));
  app.querySelectorAll('[data-meter-h]').forEach(el=>el.classList.add(`htr-${Math.max(0,Math.min(100,Math.round(Number(el.dataset.meterH)||0)))}`));

 bindForms();
 if(document.body.classList.contains('menu-open'))setMobileMenu(true);
 if(pendingComment){const e=$('#feedback');if(e&&e.dataset.assignment===pendingComment.assignment&&!e.readOnly&&e.value!==pendingComment.value){e.value=pendingComment.value;e.dispatchEvent(new Event('input'));}}
 if(focusId){const e=document.getElementById(focusId);if(e){e.focus();try{e.setSelectionRange(selection,selection);}catch{}}}tick();
}
/* v4 dashboard: approved reference layout built entirely from live exam data. */
const AUDIT_LABELS={ATTEMPT_CREATED:'Tạo lượt thi',PAIR_LOCKED:'Khóa cặp câu',QUESTION_REVEALED:'Mở câu hỏi',GRADE_SAVED:'Lưu điểm',GRADE_AMENDED:'Sửa điểm có lý do',ATTEMPT_COMPLETED:'Hoàn tất lượt thi',ATTEMPT_POSTPONED:'Tạm hoãn lượt thi',ATTEMPT_RESUMED:'Tiếp tục lượt thi',DEMO_PREVIEW_SCORES_CREATED:'Tạo điểm minh hoạ',SETTINGS_UPDATED:'Cập nhật cài đặt',EXAM_CREATED:'Tạo đợt thi',ABSENT:'Đánh dấu vắng',STUDENT_ADDED:'Thêm sinh viên',STUDENTS_IMPORTED:'Nhập danh sách lớp',BANK_IMPORTED:'Nhập ngân hàng',PUBLIC_BANK_IMPORTED:'Nhập ngân hàng công khai',QUESTIONS_APPROVED:'Đánh dấu đã đọc nhiều câu',QUESTION_APPROVED:'Đánh dấu đã đọc câu hỏi',LOADED_QUESTIONS_ACCEPTED:'Nhận câu hỏi đã nạp',QUESTION_ARCHIVED:'Lưu trữ câu hỏi',QUESTION_REPLACED:'Đổi câu hỏi',BACKUP_EXPORTED:'Xuất bản sao',REUSE_POLICY_CHANGED:'Đổi chính sách tái sử dụng',QUESTION_BANK_CLEARED:'Xóa toàn bộ câu hỏi',ROSTER_CLEARED:'Xóa danh sách sinh viên',DRAW_HISTORY_RESET:'Đặt lại lịch sử quay',EXAM_RESET:'Đặt lại kỳ thi'};
const auditLabel=type=>AUDIT_LABELS[type]||String(type||'').replace(/_/g,' ').toLowerCase();
function v4CompletedAttempts(){return S.attempts.filter(a=>a.status==='COMPLETED');}
function v4AttemptScore(a){
 const x=C.activeAssignments(a);
 if(x.length!==2 || x.some(y=>C.scoreTotal(y.scores,y.snapshot.rubric)===null))return null;
 return x.reduce((sum,y)=>sum+C.scoreTotal(y.scores,y.snapshot.rubric),0);
}
function v4Scores(){return v4CompletedAttempts().map(v4AttemptScore).filter(n=>Number.isFinite(n));}
function v4Bars(scores=v4Scores()){const buckets=[0,0,0,0,0];scores.forEach(s=>{buckets[s>=9?0:s>=8?1:s>=7?2:s>=6?3:4]++});return [{label:'9.0 – 10.0',count:buckets[0]},{label:'8.0 – 8.9',count:buckets[1]},{label:'7.0 – 7.9',count:buckets[2]},{label:'6.0 – 6.9',count:buckets[3]},{label:'Dưới 6.0',count:buckets[4]}].map(b=>({...b,pct:scores.length?100*b.count/scores.length:0}));}
function v4LectureScores(){
 const by=new Map();for(const a of v4CompletedAttempts())for(const x of C.activeAssignments(a)){
  const n=C.scoreTotal(x.scores,x.snapshot.rubric);if(n===null)continue;
  for(const l of (x.snapshot.lecture_ids||[])){if(!by.has(l))by.set(l,[]);by.get(l).push(n*2);}
 }
 return [...by.entries()].sort((a,b)=>a[0]-b[0]).map(([i,s])=>({lecture:i,label:C.LECTURES[i-1]||`Lecture ${i}`,avg:s.reduce((x,y)=>x+y,0)/s.length,count:s.length}));
}


function v4ExamFlow(a,student){
 const xs=a?C.activeAssignments(a):[],second=xs.some(x=>x.slot===2&&x.exposed_at),first=xs.some(x=>x.slot===1&&x.exposed_at),done=a?.status==='COMPLETED';
 const active=done?5:second?4:first?3:student?2:1;
 const labels=[['Chọn sinh viên','Chọn một sinh viên trong danh sách'],['Rút câu A','Câu hỏi thứ nhất · 5 điểm'],['Chấm điểm nhanh','Chấm 1 đầu điểm (/5 hoặc /10)'],['Mở câu B','Câu hỏi thứ hai · 5 điểm'],['Hoàn tất','Ghi tổng điểm /10']];
 return `<div class="v4-flow"><div class="v4-flow-head"><h3>Quy trình vấn đáp</h3><span>${done?'Hoàn tất':`Bước ${active} / 5`}</span></div><div class="v4-flow-list">${labels.map(([t,d],i)=>`<div class="v4-flow-step ${i+1===active?'is-current':''} ${i+1<active?'is-done':''}"><span class="v4-flow-num">${i+1<active?ico('check'):i+1}</span><div><strong>${t}</strong><small>${d}</small></div></div>`).join('')}</div></div>`;
}









// v7: a teacher-first assessment workspace; design primitives are semantic and data-driven.




const MOTION_MODE_KEY='oral-studio-motion-mode';
function getMotionMode(){try{const v=localStorage.getItem(MOTION_MODE_KEY);return ['focused','balanced','showtime'].includes(v)?v:'focused';}catch{return 'focused';}}
function setMotionMode(m){try{localStorage.setItem(MOTION_MODE_KEY,m);}catch{}}
function examWorkflowState(a,stuId,isRolling){
 if(isRolling)return {code:'DRAW_ANIMATING',step:'2 / 5',label:tr('Đang khóa & quay cặp câu hỏi'),tone:'blue'};
 if(!stuId)return {code:'IDLE',step:'1 / 5',label:tr('Chờ chọn sinh viên'),tone:'neutral'};
 if(!a||!a.assignments?.length)return {code:'STUDENT_SELECTED',step:'2 / 5',label:tr('Đã chọn sinh viên · Sẵn sàng rút đề'),tone:'blue'};
 if(a.status==='PAUSED'||a.status==='ABSENT')return {code:'RECOVERABLE_ERROR',step:'TẠM DỪNG',label:a.status==='ABSENT'?tr('Đã đánh dấu vắng'):tr('Lượt thi đang tạm hoãn'),tone:'amber'};
 if(a.status==='COMPLETED')return {code:'COMPLETED',step:'5 / 5',label:tr('Đã chốt điểm chính thức'),tone:'green'};
 const xs=C.activeAssignments(a),s1=xs[0]?C.scoreTotal(xs[0].scores,xs[0].snapshot.rubric):null,s2=xs[1]?C.scoreTotal(xs[1].scores,xs[1].snapshot.rubric):null;
 if(s1!==null&&s2!==null)return {code:'FINALIZATION_READY',step:'5 / 5',label:trf('Đủ điểm 2 câu ({n}/10) · Sẵn sàng chốt',{n:s1+s2}),tone:'green'};
 if(xs[1]?.exposed_at){
  return s2!==null?{code:'QUESTION_2_GRADING',step:'4 / 5',label:trf('Đã chấm Câu 2 ({n}/5) · Chờ Câu 1',{n:s2}),tone:'blue'}:{code:'QUESTION_2_REVEALED',step:'4 / 5',label:tr('Đã mở Câu 2 · Đang trình bày & chấm điểm'),tone:'blue'};
 }
 if(s1!==null)return {code:'QUESTION_2_LOCKED',step:'3 / 5',label:trf('Đã chấm Câu 1 ({n}/5) · Câu 2 đang niêm phong',{n:s1}),tone:'amber'};
 return {code:'QUESTION_1_REVEALED',step:'3 / 5',label:tr('Đã mở Câu 1 · Đang trình bày & chấm điểm'),tone:'blue'};
}
function v8HomeView(){
 const exam=currentExam(),students=exam?S.students.filter(s=>s.class_name===exam.class_name):S.students;
 const count=C.qualityBank(S).length;
 if(mode!=='demo'&&!S.questions.length&&!S.students.length&&!S.exams.length){
  return `<div class="v8-dashboard">
   <header class="v8-heading m-panel m-panel-hero" data-reveal="home-hero"><figure class="komorebi-art"><img src="assets/komorebi-countryside.webp" alt="${tr('Một ngôi lớp giữa ruộng bậc thang và một linh vật nhỏ đội lá.')}" width="1536" height="864"><figcaption>${tr('Một không gian yên tĩnh để bắt đầu buổi học.')}</figcaption></figure><div class="chapter-art" aria-hidden="true"><i></i><i></i></div><div class="v8-hero-copy"><h1><span class="m-title-vn">${tr('Bắt đầu kỳ thi vấn đáp')}</span></h1><p class="subtitle">${tr('Nạp câu hỏi và tạo lớp để bắt đầu.')}</p></div><div class="v8-header-actions">${btn(tr('Dùng thử'),'mode',`title="${tr('Mở không gian dùng thử tách biệt')}"`,'v8-button-light')}${btn('+ '+tr('Học phần mới'),'new-course','','primary m-cta')}</div></header>
   <section class="v12-onboard" aria-label="${tr('Thiết lập nhanh 3 bước')}" data-reveal="home-onboard">
    <div class="v12-onboard-steps">
     <article class="v12-onboard-step m-paper" data-reveal="home-onboard-1">
      <h2>${tr('Nạp câu hỏi')}</h2>
      <p>${tr('Gõ từng câu hoặc nhập Excel, CSV, JSON — không cần chia nhóm A/B.')}</p>
      <div class="btnrow">${btn('+ '+tr('Thêm câu hỏi'),'new-question','','primary m-cta')}${btn(tr('Nhập file'),'import-bank')}</div>
     </article>
     <article class="v12-onboard-step m-paper" data-reveal="home-onboard-2">
      <h2>${tr('Tạo lớp')}</h2>
      <p>${tr('Dán danh sách từ Excel hoặc mỗi người một dòng — hệ thống tự tạo đợt thi đi kèm.')}</p>
      <div class="btnrow">${btn('+ '+tr('Tạo lớp nhanh'),'new-class','','primary m-cta')}</div>
     </article>
     <article class="v12-onboard-step is-muted m-paper" data-reveal="home-onboard-3">
      <h2>${tr('Mở phòng thi')}</h2>
      <p>${tr('Chọn sinh viên, rút hai câu, chấm một đầu điểm và xuất bảng điểm.')}</p>
      <div class="btnrow">${btn(tr('Xem phòng thi'),'nav','data-view="exam"','v8-button-light')}${btn(tr('Tải biểu mẫu'),'nav','data-view="templates"','v8-button-light')}</div>
     </article>
    </div>
   </section>
   <footer class="v8-footer-note">${ico('info')} ${tr('Dữ liệu thật lưu riêng trong trình duyệt này, tách biệt hoàn toàn khỏi chế độ dùng thử.')}</footer>
  </div>`;
 }
 const relevant=S.attempts.filter(a=>!exam||a.exam_id===exam.id);
 const completed=relevant.filter(a=>a.status==='COMPLETED');
 const done=new Set(completed.map(a=>a.student_id)).size;
 const scores=completed.map(v4AttemptScore).filter(Number.isFinite);
 const avg=scores.length?scores.reduce((sum,n)=>sum+n,0)/scores.length:null;
 const progress=students.length?Math.round(100*done/students.length):0;
 const current=S.students.find(s=>s.student_id===studentId);
 const active=currentAttempt(),assigned=active?C.activeAssignments(active):[];
 const q1=assigned.find(q=>q.slot===1&&q.exposed_at),q2=assigned.find(q=>q.slot===2&&q.exposed_at);
 const points=q=>q?C.scoreTotal(q.scores,q.snapshot.rubric):null;
 const steps=[{n:'01',label:tr('Câu 1'),value:q1},{n:'02',label:tr('Câu 2'),value:q2}];
 const display=q=>q?`${h(q.snapshot.prompt_vi||q.snapshot.prompt_en)}`:null;
 const statusText=active?.status==='COMPLETED'?tr('Đã hoàn tất'):q1?tr('Đang làm bài'):tr('Chờ rút câu');
 const queue=[...students].sort((a,b)=>Number(relevant.some(x=>x.student_id===a.student_id&&x.status==='COMPLETED'))-Number(relevant.some(x=>x.student_id===b.student_id&&x.status==='COMPLETED'))||Number(b.student_id===studentId)-Number(a.student_id===studentId));
 const coverage=TOPICS.map((name,i)=>({no:i+1,name,count:C.qualityBank(S).filter(q=>q.lecture_ids.includes(i+1)).length}));
 const maxCoverage=Math.max(1,...coverage.map(c=>c.count));
 const nextLabel=!current?tr('Chọn sinh viên'):!q1?tr('Rút câu đầu tiên'):tr('Tiếp tục phòng thi');
 const lastBackupAt=S.settings?.last_backup_export?new Date(S.settings.last_backup_export):null;
 const lastBackupAge=lastBackupAt&&Number.isFinite(lastBackupAt.getTime())?Date.now()-lastBackupAt.getTime():null;
 const backupFresh=lastBackupAge!==null&&lastBackupAge>=0&&lastBackupAge<=7*86400000;
 const backupLabel=lastBackupAge===null?tr('Chưa xuất'):lastBackupAge<0?tr('Đồng hồ lệch'):lastBackupAge<86400000?tr('Hôm nay'):trf('Cách đây {n} ngày',{n:Math.floor(lastBackupAge/86400000)});
 const readiness=[
  {label:tr('Học phần'),val:COURSE_META.label,title:`${COURSE_META.label} · ${COURSE_META.title}`,ok:true,act:'nav',extra:'data-view="bank"'},
  {label:tr('Ngân hàng'),val:trf('{n} câu',{n:count}),title:trf('{n} câu sẵn sàng rút',{n:count}),ok:count>=2,act:'nav',extra:'data-view="bank"'},
  {label:tr('Lớp'),val:trf('{n} sinh viên',{n:students.length}),title:trf('{n} sinh viên',{n:students.length}),ok:students.length>0,act:'nav',extra:'data-view="students"'},
  {label:tr('Đợt thi'),val:exam?exam.name:tr('Chưa có'),title:exam?exam.name:tr('Chưa tạo đợt thi'),ok:Boolean(exam),act:'nav',extra:'data-view="exam"'},
  {label:tr('Bản sao lưu'),val:backupLabel,title:trf('Bản sao lưu: {what}',{what:backupLabel}),ok:backupFresh,act:'nav',extra:'data-view="backup"'},
  {label:tr('Màn chiếu'),val:tr('Sẵn sàng'),title:tr('Màn chiếu độc lập, sẵn sàng trình chiếu'),ok:true,act:'projector',extra:''}
 ];
 const allReady=readiness.every(i=>i.ok);
 return `<div class="v8-dashboard">
 <header class="v8-heading m-panel m-panel-hero" data-reveal="home-hero"><div class="chapter-art" aria-hidden="true"><i></i><i></i></div><div class="v8-hero-copy"><h1><span class="chapter-title" lang="ja" aria-hidden="true">口頭試問</span><span class="m-title-vn">${tr('Tổng quan kỳ thi')}</span></h1><p class="subtitle">${tr('Theo dõi tiến độ và chọn sinh viên tiếp theo.')} ${mode==='demo'?`<b class="v8-demo-tag">${tr('Dùng thử')}</b>`:''}</p></div><div class="v8-header-actions">${btn(tr('Màn chiếu'),'projector',`title="${tr('Mở màn chiếu cho sinh viên')} (Màn 2)"`,'v8-button-light')}${btn(tr('Ngân hàng câu hỏi'),'nav','data-view="bank"','v8-button-light')}${btn(tr('Mở phòng thi'),'nav','data-view="exam"','primary m-cta')}</div></header>
  <section class="v12-readiness-strip m-rail" aria-label="${tr('Kiểm tra sẵn sàng phòng thi')}" data-reveal="home-ready">${readiness.map(item=>`<button type="button" class="v12-ready-pill ${item.ok?'is-ok':'is-warn'}" data-act="${item.act}" ${item.extra} title="${h(item.title)}"><span class="v12-ready-dot" aria-hidden="true">${item.ok?'✓':'!'}</span><div><small>${h(item.label)}</small><strong>${h(item.val)}</strong></div></button>`).join('')}</section>
  <div class="v8-facts m-bento-grid" role="group" aria-label="${tr('Tình trạng kỳ thi')}"><div class="v8-fact v8-fact-major m-kpi-card" data-reveal="home-kpi-1"><span class="sa-kpi-icon" aria-hidden="true">${ico('students')}</span><span class="sa-kpi-label">${tr('Tiến độ lớp')}</span><div class="sa-kpi-val"><strong>${done}<small> / ${students.length}</small></strong><em class="sa-delta">${progress}%</em></div><div class="v8-mini-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${progress}" aria-label="${trf('Tiến độ lớp: {n}%',{n:progress})}"><i data-meter="${progress}"></i></div><p>${trf('{n}% đã hoàn tất',{n:progress})}</p></div><div class="v8-fact m-kpi-card" data-reveal="home-kpi-2"><span class="sa-kpi-icon" aria-hidden="true">${ico('bank')}</span><span class="sa-kpi-label">${tr('Sẵn sàng rút')}</span><div class="sa-kpi-val"><strong>${count}</strong><em class="sa-delta ${count>=2?'is-positive':'is-warn'}">${count>=2?tr('Đủ rút'):tr('Cần thêm')}</em></div><p>${tr('Dùng được ngay')}</p></div><div class="v8-fact m-kpi-card" data-reveal="home-kpi-3"><span class="sa-kpi-icon" aria-hidden="true">${ico('analytics')}</span><span class="sa-kpi-label">${tr('Điểm trung bình')}</span><div class="sa-kpi-val"><strong>${avg===null?'—':avg.toFixed(2)}<small> / 10</small></strong><em class="sa-delta">${trf('{n} lượt',{n:scores.length})}</em></div><p>${tr('Từ lượt đã chốt')}</p></div><div class="v8-fact m-kpi-card" data-reveal="home-kpi-4"><span class="sa-kpi-icon" aria-hidden="true">${ico('timer')}</span><span class="sa-kpi-label">${tr('Thời lượng mỗi câu')}</span><div class="sa-kpi-val"><strong>${exam?.time_limit_seconds||120}<small> ${tr('giây')}</small></strong><em class="sa-delta">${tr('2 câu/lượt')}</em></div><p>${trf('{n} giây mỗi sinh viên',{n:(exam?.time_limit_seconds||120)*2})}</p></div></div>
  <div class="v8-desk-grid">
   <section class="v8-exam-desk m-panel m-bento-main" data-reveal="home-desk" aria-label="${tr('Bàn điều hành thi')}"><div class="v8-area-title"><div><h2>${tr('Lượt thi hiện tại')}</h2></div><span class="v8-chip">${h(statusText)}</span></div>
    <div class="v8-candidate-line"><div><span>${tr('Sinh viên đang chọn')}</span><strong>${h(current?.full_name||tr('Chưa chọn sinh viên'))}</strong><small>${h(current?.student_id||tr('Chọn một sinh viên từ danh sách bên cạnh'))} ${current?'· '+h(current.class_name):''}</small></div>${current?btn(tr('Đổi sinh viên'),'nav','data-view="students"','v8-link'):''}</div>
    <div class="v8-question-sheet-grid">${steps.map(item=>`<article class="v8-question-sheet ${item.value?'is-revealed':'is-sealed'}" aria-label="${trf('Câu {n}: {what}',{n:item.n,what:item.value?tr('Đã hiển thị'):tr('Chưa hiển thị')})}"><div class="v8-sheet-top"><span>${item.n} / ${item.label}</span><b>${tr('5 điểm')}</b></div><div class="v8-sheet-content">${item.value?`<h3>${display(item.value)}</h3><p>${trf('Bài {lectures} · {id}',{lectures:h(item.value.snapshot.lecture_ids.join(', ')),id:h(item.value.snapshot.id)})}</p>`:`<h3>${item.n==='01'?tr('Câu hỏi đang chờ rút'):tr('Câu thứ hai được giữ kín')}</h3><p>${item.n==='01'?tr('Đề được chọn từ ngân hàng hiện có.'):tr('Mở ngay khi cần hoặc chấm gộp 1 đầu điểm /10.')}</p>`}</div><div class="v8-sheet-bottom"><span>${item.value?tr('Đã hiển thị'):tr('Chưa hiển thị')}</span><strong>${item.value?(points(item.value)===null?tr('Chưa chấm'):points(item.value)+'/5'):'—'}</strong></div></article>`).join('')}</div>
    <div class="v8-desk-actions"><div><strong>${!current?tr('Chọn sinh viên để bắt đầu.'):!q1?tr('Sẵn sàng khóa cặp câu hỏi.'):active?.status==='COMPLETED'?tr('Điểm đã được lưu vào bảng điểm.'):tr('Tiếp tục chấm điểm trong phòng thi.')}</strong><p>${tr('2 câu hỏi')} · ${exam?.time_limit_seconds||120} ${tr('giây/câu')}</p></div>${btn(nextLabel,!current?'dashboard-pick-student':'dashboard-draw','','v8-button-dark m-cta',!exam)}</div>
   </section>
   <aside class="v8-queue m-panel m-bento-rail" data-reveal="home-queue" aria-label="${tr('Danh sách thứ tự thi')}"><div class="v8-area-title"><div><h2>${tr('Danh sách chờ')}</h2></div>${btn(tr('Danh sách đầy đủ')+' '+ico('arrow'),'nav','data-view="students"','v8-link')}</div><div class="v8-queue-head"><span>${trf('{done} / {total} hoàn tất',{done,total:students.length})}</span><strong>${progress}%</strong></div><div class="v8-queue-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${progress}" aria-label="${tr('Tiến độ danh sách chờ')}"><i data-meter="${progress}"></i></div><div class="v8-queue-list">${queue.slice(0,5).map(st=>{const finished=relevant.some(a=>a.student_id===st.student_id&&a.status==='COMPLETED');const active=st.student_id===studentId;return `<div class="v8-queue-row ${active?'is-current':''}"><div class="v8-queue-identity"><strong>${h(st.full_name)}</strong><small>${h(st.student_id)}</small></div><span class="v8-queue-status">${finished?tr('Đã thi'):active?tr('Đang chọn'):tr('Chờ thi')}</span>${!finished?btn(tr('Mở'),'go-student',`data-id="${h(st.student_id)}"`,'v8-queue-open'):''}</div>`}).join('')||`<p class="v8-empty">${tr('Chưa có sinh viên — tạo lớp hoặc nhập danh sách.')}</p>`}</div><div class="v8-queue-footer">${btn(tr('Nhập / quản lý sinh viên'),'nav','data-view="students"','v8-button-light')}</div></aside>
  </div>
  <section class="v8-course-coverage m-panel" data-reveal="home-coverage"><div class="v8-area-title"><div><h2>${tr('Phạm vi ngân hàng')}</h2></div>${btn(tr('Xem câu hỏi')+' '+ico('arrow'),'nav','data-view="bank"','v8-link')}</div><div class="v8-coverage-list">${coverage.map(l=>`<div class="v8-coverage-item"><span class="v8-coverage-name">${h(l.name)}</span><span class="v8-coverage-track" aria-hidden="true"><i data-meter="${Math.max(2,Math.round(100*l.count/maxCoverage))}"></i></span><strong>${l.count}</strong></div>`).join('')}</div></section>
  <footer class="v8-footer-note">${ico('info')} ${mode==='demo'?tr('Dữ liệu thử nghiệm tách biệt với điểm chính thức.'):tr('Dữ liệu lưu cục bộ trong trình duyệt.')} ${tr('Hãy xuất bản sao lưu sau mỗi buổi thi.')}</footer>
 </div>`;
}
function homeView(){return v8HomeView();}
function analyticsView(){
 const scores=v4Scores(),topic=v4LectureScores(),scoped=currentExam();
 const avg=scores.length?scores.reduce((a,b)=>a+b,0)/scores.length:null;
 const bins=v4Bars(),maxBin=Math.max(1,...bins.map(b=>b.count));
 const coverage=TOPICS.map((name,i)=>{const all=S.questions.filter(x=>x.lecture_ids.includes(i+1)),approved=C.qualityBank(S).filter(x=>x.lecture_ids.includes(i+1));return {name,no:i+1,total:all.length,approved:approved.length};});
 const topCoverage=Math.max(1,...coverage.map(c=>c.approved));
 return `${pagehead(tr('Phân tích'),tr('Điểm thật từ các lượt đã chốt, không số minh họa.'),btn(tr('Xuất báo cáo Excel'),'export-xlsx','','primary m-cta'))}
 <div class="v12-summary" role="group" aria-label="${tr('Chỉ số học phần')}" data-reveal="analytics-summary"><div><span>${tr('Lượt đã chốt')}</span><strong>${v4CompletedAttempts().length}</strong><small>${tr('Bài thi hoàn tất')}</small></div><div><span>${tr('Điểm trung bình')}</span><strong>${avg===null?'—':avg.toFixed(2)}<em>/ 10</em></strong><small>${trf('Trên {n} lượt có điểm',{n:scores.length})}</small></div><div><span>${tr('Bài đã đánh giá')}</span><strong>${topic.length}<em>/ ${TOPICS.length}</em></strong><small>${tr('Có điểm trung bình theo bài')}</small></div><div><span>${tr('Đợt thi hiện tại')}</span><strong class="v12-summary-name">${h(scoped?.name||tr('Chưa chọn'))}</strong><small>${scoped?h(scoped.class_name):tr('Chọn đợt thi trong phòng thi')}</small></div></div>
 <div class="v12-analytics-grid">
  <section class="panel m-panel" data-reveal="analytics-dist"><div class="v12-card-head"><h2>${tr('Phân bố điểm')}</h2></div><div class="v12-chart-rows">${bins.map(b=>`<div class="v12-chart-row" role="img" aria-label="${trf('Điểm {label}: {n} lượt thi',{label:h(b.label),n:b.count})}"><span>${h(b.label)}</span><div class="track" aria-hidden="true"><i data-meter="${Math.round(100*b.count/maxBin)}"></i></div><b>${b.count}</b></div>`).join('')}</div><p class="v12-analytics-note">${scores.length?trf('Điểm trung bình {avg} / 10 trên {n} lượt đã chốt.',{avg:avg.toFixed(2),n:scores.length}):tr('Chưa có lượt hoàn tất — biểu đồ cập nhật khi chốt điểm.')}</p></section>
  <section class="panel m-panel" data-reveal="analytics-topics"><div class="v12-card-head"><h2>${tr('Điểm trung bình theo bài')}</h2></div><div class="v12-chart-rows">${topic.length?topic.map(t=>`<div class="v12-chart-row is-lecture" role="img" aria-label="${trf('Điểm trung bình Bài {no} · {label}: {avg} trên 10',{no:String(t.lecture).padStart(2,'0'),label:h(t.label),avg:t.avg.toFixed(1)})}"><span title="${h(t.label)}">${trf('Bài {no} · {label}',{no:String(t.lecture).padStart(2,'0'),label:h(t.label)})}</span><div class="track" aria-hidden="true"><i data-meter="${Math.min(100,t.avg*10)}"></i></div><b>${t.avg.toFixed(1)}</b></div>`).join(''):`<p class="v12-analytics-note v12-note-flush">${tr('Chưa có câu nào được chấm.')}</p>`}</div><p class="v12-analytics-note">${tr('Thang 0–10, quy đổi từ điểm /5 của từng câu theo rubric.')}</p></section>
 </div>
 <section class="panel m-panel" data-reveal="analytics-coverage"><div class="v12-card-head"><h2>${tr('Độ phủ ngân hàng theo bài giảng')}</h2><span class="v12-head-note">${trf('{n} câu dùng được',{n:C.qualityBank(S).length})}</span>${btn(tr('Mở ngân hàng'),'nav','data-view="bank"','small')}</div><div class="v12-lecture-list">${coverage.map(c=>`<div class="v12-lecture-row" role="img" aria-label="${trf('Bài {no} · {name}: {approved} câu dùng được trên {total} câu',{no:String(c.no).padStart(2,'0'),name:h(c.name),approved:c.approved,total:c.total})}"><span>${trf('Bài {no} · {name}',{no:String(c.no).padStart(2,'0'),name:h(c.name)})}</span><div class="track" aria-hidden="true"><i data-meter="${Math.max(2,Math.round(100*c.approved/topCoverage))}"></i></div><b>${c.approved} / ${c.total}</b></div>`).join('')}</div><p class="v12-analytics-note">${tr('Mọi câu trong ngân hàng đều rút được — nên đọc lại nội dung và rubric trước buổi thi chính thức.')}</p></section>`;
}

function filteredQuestions(){
 return S.questions.filter(q=>{
  const matchSearch=!filter.search||C.normalize(q.prompt_en+' '+(q.prompt_vi||'')+' '+(q.title_en||'')+' '+(q.title_vi||'')+' '+(q.topic||'')+' '+(q.topic_vi||'')+' '+q.id).includes(C.normalize(filter.search));
  const matchLecture=!filter.lecture||(filter.lecture==='integrated'?q.integrated||(q.lecture_ids||[]).length>1:(q.lecture_ids||[]).includes(Number(filter.lecture)));
  const qGroup=C.normalizeQuestionGroup(q.question_group);
  const matchGroup=!filter.group||qGroup===filter.group;
  const matchStatus=filter.status?q.review_status===filter.status:q.review_status!=='ARCHIVED';
  return matchSearch&&matchLecture&&matchGroup&&matchStatus;
 });
}
function bankQuestionRow(q){
 const qGroup=C.normalizeQuestionGroup(q.question_group);
 const lecText=q.integrated||(q.lecture_ids||[]).length>1?trf('Tích hợp · Bài {lectures}',{lectures:(q.lecture_ids||[]).join(', ')}):TOPICS.length===1&&TOPICS[0]==='Tất cả câu hỏi'?tr('Chung cả môn'):trf('Bài {lectures}',{lectures:(q.lecture_ids||[1]).join(', ')});
 const diffText=q.difficulty_label||(q.difficulty_band==='stretch'?tr('Nâng cao'):tr('Cơ bản'));
 const statusText=q.review_status==='APPROVED'?tr('Sẵn sàng'):q.review_status==='ARCHIVED'?tr('Lưu trữ'):tr('Nháp');
 const metaParts=[`<span class="v3-q-number">${h(q.id)}</span>`,h(lecText),...(qGroup==='A'||qGroup==='B'?[trf('Nhóm {g}',{g:h(qGroup)})]:[]),h(diffText)];
 const ansItems=C.questionAnswers(q);
 const ansBlock=ansItems.length?`<details class="v12-bank-answer"><summary>${tr('Xem đáp án kỳ vọng (chỉ giảng viên')}</summary><div class="v12-bank-answer-body">${ansItems.length===1?`<p>${h(ansItems[0].vi||ansItems[0].en)}${ansItems[0].en&&ansItems[0].vi?`<br><span class="muted" lang="en">${h(ansItems[0].en)}</span>`:''}</p>`:`<ul>${ansItems.map(a=>`<li>${h(a.vi||a.en)}${a.en&&a.vi?`<br><span class="muted" lang="en">${h(a.en)}</span>`:''}</li>`).join('')}</ul>`}</div></details>`:'';
 return `<article class="v3-question-row"><div class="v3-row-check"><input type="checkbox" data-select-q="${h(q.id)}" ${selected.has(q.id)?'checked':''} aria-label="${trf('Chọn {id}',{id:h(q.id)})}"></div><div class="v3-row-content"><div class="v3-row-labels">${metaParts.join('<span class="v3-meta-sep" aria-hidden="true">·</span>')}<span class="v3-row-status ${q.review_status==='APPROVED'?'is-approved':''}">${h(statusText)}</span>${ansItems.length?`<span class="v12-answer-badge">${tr('Có đáp án')}</span>`:''}</div><strong lang="${q.prompt_vi?.trim()?"vi":"en"}">${h(isVietnameseSourceQuestion(q)?q.prompt_vi:(q.title_vi||q.prompt_vi||q.prompt_en||q.reference_mcq?.question||tr('[Cần chuyển sang câu vấn đáp]')))}</strong>${isVietnameseSourceQuestion(q)?'':q.task_vi?`<p lang="vi" class="tiny muted">${h(q.task_vi)}</p>`:''}${ansBlock}<div class="v3-row-footer">${[...(q.topic_vi||q.topic?[h(q.topic_vi||q.topic)]:[]),...(q.question_form?[h(q.question_form)]:[]),trf('{n} giây',{n:q.time_limit_seconds})].join('<span class="v3-meta-sep" aria-hidden="true">·</span>')}</div></div><div class="v3-row-action">${btn(tr('Chỉnh sửa'),'edit-question',`data-id="${h(q.id)}"`,'small ghost')}</div></article>`;
}
function bankView(){
 const qs=filteredQuestions(), modeGroup=filter.groupBy||'lecture';
 const isGrouped=modeGroup==='lecture'||modeGroup==='topic'||modeGroup==='group';
 const pageSize=isGrouped?120:25;
 const pages=Math.max(1,Math.ceil(qs.length/pageSize));filter.page=Math.min(filter.page,pages-1);
 const items=qs.slice(filter.page*pageSize,(filter.page+1)*pageSize);
 const groups=C.groupQuestionsBy(items,modeGroup,TOPICS);
 const activeBank=S.questions.filter(q=>q.review_status!=='ARCHIVED');
 const singleTopicCourse=TOPICS.length===1&&TOPICS[0]==='Tất cả câu hỏi';
 const quickAddBar=`<form class="v12-quick-add" data-quick-add-form>
  <input id="quick-q-text" type="text" placeholder="${tr('Thêm nhanh một câu hỏi... (Enter để lưu)')}" aria-label="${tr('Nội dung câu hỏi thêm nhanh')}" autocomplete="off">
  ${singleTopicCourse?'':select('quick-q-lecture',TOPICS.map((t,i)=>[i+1,`Bài ${String(i+1).padStart(2,'0')}`]),filter.lecture&&filter.lecture!=='integrated'?filter.lecture:1,tr('Bài học cho câu thêm nhanh'))}
  <button type="submit" class="primary small" data-act="quick-add-question">+ ${tr('Thêm nhanh')}</button>
 </form>`;
 if(!S.questions.length){
  return `<div class="v3-bank-page">${pagehead(tr('Ngân hàng câu hỏi'),tr('Soạn nhanh hoặc nhập hàng loạt, câu nào cũng rút được.'),btn(tr('Tải mẫu'),'question-template')+btn(tr('Nhập file'),'import-bank')+btn('+ '+tr('Thêm câu hỏi'),'new-question','','primary m-cta'))}
   <section class="panel v12-empty-card m-paper" data-reveal="bank-empty"><div class="big">${tr('Ngân hàng đang trống')}</div><p>${tr('Gõ một câu bên dưới, hoặc nhập CSV / Excel / JSON.')}</p><div class="v12-quick-add-wrap">${quickAddBar}</div><div class="btnrow">${btn(tr('Tải mẫu'),'question-template')}${btn(tr('Nhập file'),'import-bank')}${btn('+ '+tr('Thêm câu hỏi'),'new-question','','primary m-cta')}</div></section>
  </div>`;
 }
 const approved=C.qualityBank(S).length;
 const topicCount=new Set(activeBank.map(q=>String(q.topic_vi||q.topic||'').trim()).filter(Boolean)).size;
 const coveredLectures=TOPICS.filter((_,i)=>C.qualityBank(S).some(q=>q.lecture_ids.includes(i+1))).length;
 const lectureCoverage=TOPICS.map((_,i)=>C.qualityBank(S).filter(q=>q.lecture_ids.includes(i+1)).length),maxLectureCoverage=Math.max(1,...lectureCoverage);
 const vietnameseCount=activeBank.filter(isVietnameseSourceQuestion).length;
 const groupModes=[['lecture',tr('Theo bài học')],['topic',tr('Theo chủ đề')],['all',tr('Tất cả (gộp chung)')],['group',tr('Nhóm A/B')]];
 const listHTML=items.length?(isGrouped
  ?groups.map((g,gi)=>`<details class="v12-qgroup" ${gi<3||groups.length<=4?'open':''}><summary class="v12-qgroup-head"><div><strong>${h(g.title)}</strong>${/^\s*\d+\s+câu hỏi\s*$/.test(g.subtitle)?'':`<small>${h(g.subtitle)}</small>`}</div><span class="v12-qgroup-count">${trf('{n} câu',{n:g.items.length})}</span></summary><div class="v12-qgroup-body">${g.items.map(bankQuestionRow).join('')}</div></details>`).join('')
  :items.map(bankQuestionRow).join('')
 ):`<div class="v3-no-questions"><p>${activeBank.length?trf('Không tìm thấy câu hỏi cho “{what}”.',{what:h(filter.search||tr('bộ lọc hiện tại'))}):tr('Ngân hàng chưa có câu hỏi nào đang hoạt động.')}</p>${activeBank.length?btn(tr('Xóa bộ lọc'),'clear-bank-filters'):btn('+ '+tr('Thêm câu hỏi'),'new-question','','primary')}</div>`;
 return `<div class="v3-bank-page">${vietnameseCount?`<div class="note warn"><b>${tr('Bộ 500 câu tiếng Việt')}</b> · ${trf('{n} câu thuộc nguồn HSB3102E (gồm 32 câu tích hợp). Có thể xem theo bài học, chủ đề hoặc gộp chung toàn bộ để dễ quản lý.',{n:vietnameseCount})}</div>`:''}${pagehead(tr('Ngân hàng câu hỏi'),tr('Soạn nhanh hoặc nhập hàng loạt, câu nào cũng rút được.'),btn(tr('Tải mẫu nhập'),'question-template')+btn(tr('Nhập file'),'import-bank')+btn(tr('Xóa toàn bộ câu hỏi'),'clear-questions','','danger')+btn('+ '+tr('Thêm câu hỏi'),'new-question','','primary m-cta'))}
 <div class="v12-summary" role="group" aria-label="${tr('Tổng quan ngân hàng câu hỏi')}" data-reveal="bank-summary"><div><span>${tr('Sẵn sàng rút')}</span><strong>${approved}<em>/ ${activeBank.length}</em></strong><small>${tr('Dùng được ngay')}</small></div><div><span>${singleTopicCourse?tr('Phạm vi'):tr('Độ phủ bài học')}</span><strong>${singleTopicCourse?tr('Cả môn'):`${coveredLectures}<em>/ ${TOPICS.length}</em>`}</strong><small>${singleTopicCourse?tr('Gộp chung cả môn'):tr('Bài có câu hỏi')}</small></div><div><span>${tr('Chủ đề')}</span><strong>${topicCount||'—'}</strong><small>${topicCount?tr('Chủ đề đã phân loại'):tr('Chưa gắn tag chủ đề')}</small></div><div><span>${tr('Đang hiển thị')}</span><strong>${qs.length}</strong><small>${groupModes.find(x=>x[0]===modeGroup)?.[1]||tr('Theo bài học')}</small></div></div>
 <div class="v3-library-shell" data-reveal="bank-list"><section class="v3-library-main m-paper">${quickAddBar}<div class="v3-filterbar"><div class="v3-search-wrap">${ico('search')}${input('bank-search',filter.search,tr('Tìm nội dung, mã câu hỏi, chủ đề...'),'search',tr('Tìm câu hỏi'))}</div><div class="v3-filter-selects">${singleTopicCourse?'':select('bank-lecture',[['',tr('Tất cả bài học')],...TOPICS.map((t,i)=>[i+1,trf('Bài {no} · {name}',{no:String(i+1).padStart(2,'0'),name:t})]),['integrated',tr('Tích hợp / Nhiều bài')]],filter.lecture,'Lọc theo bài học')}${select('bank-status',[['',tr('Đang sử dụng')],['APPROVED',tr('Sẵn sàng')],['DRAFT',tr('Nháp')],['ARCHIVED',tr('Lưu trữ')]],filter.status,tr('Lọc theo trạng thái'))}${modeGroup==='group'?select('bank-group',[['',tr('Tất cả nhóm')],['ALL',tr('Chung (không A/B)')],['A',tr('Nhóm A')],['B',tr('Nhóm B')]],filter.group,tr('Lọc theo nhóm câu hỏi')):''}</div></div>
 <div class="v12-groupby-bar" role="group" aria-label="${tr('Cách nhóm câu hỏi')}"><span>${tr('Nhóm theo')}</span><div class="v12-groupby-pills">${groupModes.map(([k,label])=>`<button type="button" class="v12-group-pill ${modeGroup===k?'is-active':''}" data-act="set-bank-group" data-group="${k}" aria-pressed="${modeGroup===k}">${h(label)}</button>`).join('')}</div></div>
 <div class="v3-library-toolbar"><div><strong>${trf('{n} câu hỏi',{n:qs.length.toLocaleString('vi-VN')})}</strong><span> · ${trf('{n} đã chọn',{n:selected.size})}</span></div><div class="v3-toolbar-btns">${btn(tr('Đánh dấu đã đọc'),'approve-selected','','small',!selected.size)}${btn(tr('Kiểm tra trùng'),'duplicates','','small')}${btn(tr('Xuất JSON'),'export-bank','','small')}${btn(tr('Xuất CSV'),'export-bank-csv','','small')}${COURSE_ID==='HSB3102E'?btn(tr('Tải 500 câu JSON'),'download-vietnamese-json','','small')+btn(tr('Tải 500 câu CSV'),'download-vietnamese-csv','','small'):''}</div></div>
 <div class="v3-questions-list"><label class="v3-check-all"><input type="checkbox" id="select-page" aria-label="${tr('Chọn toàn bộ câu trang này')}" ${items.length&&items.every(q=>selected.has(q.id))?'checked':''}><span>${tr('Chọn tất cả trang này')}</span><span>${trf('Trang {a} / {b}',{a:filter.page+1,b:pages})}</span></label>${listHTML}</div>
 <div class="v3-pagination"><span>${trf('Hiển thị {a} / {b} câu',{a:items.length,b:qs.length})}</span><div class="btnrow">${btn(tr('← Trang trước'),'bank-prev','','small',filter.page===0)}${btn(tr('Trang tiếp →'),'bank-next','','small',filter.page>=pages-1)}</div></div></section>
 <aside class="v6-bank-aside" data-reveal="bank-aside"><div class="v6-bank-inspector m-paper"><span class="v6-mini-label">${tr('Phạm vi')}</span><h2>${singleTopicCourse?tr('Gộp chung cả môn'):tr('Phân bố theo bài học')}</h2><p>${singleTopicCourse?tr('Mọi câu hỏi được rút chung mà không cần chia bài hay nhóm A/B.'):tr('Bấm vào một bài để lọc nhanh câu hỏi của bài đó.')}</p><div class="v6-bank-coverage">${TOPICS.map((name,i)=>{const count=lectureCoverage[i];const active=String(filter.lecture)===String(i+1);return `<button type="button" class="v6-bank-coverage-row ${active?'is-active':''}" data-act="filter-bank-lecture" data-lecture="${i+1}" title="${h(name)}"><b>${String(i+1).padStart(2,'0')}</b><div><span>${h(name)}</span><i><em data-meter="${Math.round(count/maxLectureCoverage*100)}"></em></i></div><strong>${count}</strong></button>`}).join('')}</div>${filter.lecture?btn(tr('Hiện tất cả bài'),'filter-bank-lecture','data-lecture=""','small'):''}<div class="v6-bank-notice">${ico('info')} ${tr('Có thể thêm câu hỏi tự do mà không cần điền nhóm A/B, mã family hay rubric phức tạp.')}</div></div></aside></div>
 </div>`;
}
function sortTh(act,col,label,state){
 const active=state.col===col,dir=active?state.dir:'none',arrow=active?(state.dir==='ascending'?'↑':'↓'):'↕';
 return `<th scope="col" aria-sort="${dir}"><button type="button" class="th-sort-btn" data-act="${act}" data-col="${col}">${label}<span class="th-sort-icon" aria-hidden="true">${arrow}</span></button></th>`;
}
function studentsView(){
 const allClasses=classes();
 const completedAttempts=S.attempts.filter(a=>a.status==='COMPLETED'),doneStudents=new Set(completedAttempts.map(a=>a.student_id)),completion=S.students.length?Math.round(100*doneStudents.size/S.students.length):0;
 const statusOf=id=>C.studentExamStatus(id,S.attempts);
 const dir=studentSort.dir==='ascending'?1:-1;
 const rows=S.students.filter(s=>{
  const matchSearch=C.normalize(s.student_id+' '+s.full_name+' '+s.class_name).includes(C.normalize(studentsSearch));
  const matchClass=!studentsClass||s.class_name===studentsClass;
  const st=statusOf(s.student_id).status;
  const matchStatus=!studentsStatus||(studentsStatus==='ACTIVE'?(st==='IN_PROGRESS'||st==='READY'||st==='PAUSED'):st===studentsStatus);
  return matchSearch&&matchClass&&matchStatus;
 }).sort((a,b)=>{
  if(studentSort.col==='name')return dir*viCollator.compare(a.full_name,b.full_name);
  if(studentSort.col==='class')return dir*(viCollator.compare(a.class_name,b.class_name)||viCollator.compare(a.student_id,b.student_id));
  if(studentSort.col==='done')return dir*(statusOf(a.student_id).completedCount-statusOf(b.student_id).completedCount||viCollator.compare(a.student_id,b.student_id));
  return dir*viCollator.compare(a.student_id,b.student_id);
 });
 const pages=Math.max(1,Math.ceil(rows.length/30));studentPage=Math.min(studentPage,pages-1);const visible=rows.slice(studentPage*30,(studentPage+1)*30);
 if(!S.students.length){
  return pagehead(tr(V.students),tr('Dán danh sách hoặc nhập CSV/Excel, mã sinh viên giữ nguyên số 0.'),btn(tr('Tải mẫu'),'student-template')+btn('+ '+tr('Lớp mới'),'new-class')+btn(tr('Nhập CSV/Excel'),'import-students','','primary m-cta'))+
  `<section class="panel v12-empty-card m-paper" data-reveal="students-empty"><div class="big">${tr('Chưa có lớp hoặc sinh viên')}</div><p>${tr('Dán danh sách từ Excel hoặc nhập CSV/Excel — hệ thống tự tạo đợt thi đi kèm.')}</p><div class="btnrow">${btn('+ '+tr('Lớp mới'),'new-class')}${btn(tr('Tải mẫu'),'student-template')}${btn(tr('Nhập CSV/Excel'),'import-students','','primary m-cta')}${btn('+ '+tr('Sinh viên'),'new-student')}</div></section>`;
 }
 return pagehead(tr(V.students),tr('Dán danh sách hoặc nhập CSV/Excel, mã sinh viên giữ nguyên số 0.'),btn(tr('Tải mẫu'),'student-template')+btn('+ '+tr('Lớp mới'),'new-class')+btn('+ '+tr('Sinh viên'),'new-student')+btn(tr('Xóa toàn bộ sinh viên'),'clear-students','','danger')+btn(tr('Nhập CSV/Excel'),'import-students','','primary m-cta'))+
 `<div class="v12-summary" role="group" aria-label="${tr('Tổng quan danh sách sinh viên')}" data-reveal="students-summary"><div><span>${tr('Sinh viên')}</span><strong>${S.students.length}</strong><small>${trf('Trong {n} lớp đang quản lý',{n:allClasses.length})}</small></div><div><span>${tr('Lớp')}</span><strong>${allClasses.length}</strong><small>${tr('Mỗi lớp gắn với một đợt thi')}</small></div><div><span>${tr('Lượt hoàn tất')}</span><strong>${completedAttempts.length}</strong><small>${tr('Điểm đã chốt trong bảng điểm')}</small></div><div><span>${tr('Tỷ lệ hoàn tất')}</span><strong>${completion}<em>%</em></strong><small>${trf('{a} / {b} sinh viên đã thi',{a:doneStudents.size,b:S.students.length})}</small></div></div>`+
 `<section class="panel v12-table-panel m-panel" data-reveal="students-table"><div class="filterbar v12-stu-filters">${input('students-search',studentsSearch,tr('Tìm mã, họ tên hoặc lớp...'),'search',tr('Tìm sinh viên'))}${allClasses.length>1?select('students-class',[['',tr('Tất cả lớp')],...allClasses.map(c=>[c,c])],studentsClass,tr('Lọc theo lớp')):''}${select('students-status',[['',tr('Tất cả trạng thái')],['PENDING',tr('Chưa thi')],['ACTIVE',tr('Đang thi / Tạm hoãn')],['COMPLETED',tr('Đã hoàn tất')],['ABSENT',tr('Vắng')]],studentsStatus,tr('Lọc theo trạng thái thi'))}<span class="tiny muted">${rows.length} / ${S.students.length}</span></div><div class="tablewrap"><table class="v12-students-table"><caption class="sr-only">${tr('Danh sách sinh viên và tiến độ dự thi vấn đáp')}</caption><thead><tr>${sortTh('sort-students','id',tr('Mã sinh viên'),studentSort)}${sortTh('sort-students','name',tr('Họ tên'),studentSort)}${sortTh('sort-students','class',tr('Lớp'),studentSort)}${sortTh('sort-students','done',tr('Trạng thái'),studentSort)}<th scope="col">${tr('Thao tác')}</th></tr></thead><tbody>${visible.map(s=>{const st=statusOf(s.student_id),tone=st.status==='COMPLETED'?'green':st.status==='ABSENT'||st.status==='PAUSED'?'amber':'';const badge=st.status==='COMPLETED'&&st.score!==null?`${st.score} / 10`:(tr(STATUS[st.status])||tr(V.pending));return `<tr><td><strong>${h(s.student_id)}</strong></td><td><div class="student-cell"><strong>${h(s.full_name)}</strong></div><small class="v12-student-class-mobile">${h(s.class_name)}</small></td><td>${h(s.class_name)}</td><td>${tag(badge,tone)}</td><td><div class="btnrow">${S.exams.some(e=>e.class_name===s.class_name)?btn(st.status==='COMPLETED'?tr('Xem'):tr('Vào thi'),'go-student',`data-id="${h(s.student_id)}"`,'small'):''}${btn(tr('Sửa'),'edit-student',`data-id="${h(s.student_id)}"`,'small ghost')}</div></td></tr>`;}).join('')}</tbody></table></div><div class="pagination"><span>${trf('{n} sinh viên · Trang {a} / {b}',{n:rows.length,a:studentPage+1,b:pages})}</span><div class="btnrow">${btn(tr(V.prev),'students-prev','','small',studentPage===0)}${btn(tr(V.next),'students-next','','small',studentPage>=pages-1)}</div></div>${rows.length?'':`<div class="empty"><p>${tr('Không tìm thấy sinh viên phù hợp bộ lọc hiện tại.')}</p>${btn(tr('Xóa bộ lọc'),'clear-student-search')}</div>`}</section>`;
}
/** Read the currently visible question aloud. Shared by the Speak button and the
 *  automatic reveal path, so a drawn question is spoken the moment it appears.
 *  Returns the engine used ('elevenlabs' | 'mistral' | 'browser' | 'cancelled'). */
async function speakVisibleQuestion({automatic=false}={}){
 if(automatic)return 'none'; // Auto-read TTS turned off
 const a=currentAttempt();
 const x=a&&C.activeAssignments(a).find(q=>q.slot===a.visible_slot&&q.exposed_at);
 if(!x)return 'none';
 const pref=S.settings.language||'en';
 const prompt=pref==='vi'&&x.snapshot.prompt_vi?x.snapshot.prompt_vi:(x.snapshot.prompt_en||x.snapshot.prompt_vi||'');
 if(!prompt)return 'none';
 const lang=/[ăâđêôơưáàảãạắằẳẵặấầẩẫậéèẻẽẹếềểễệíìỉĩịóòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵ]/i.test(prompt)?'vi':'en';
 try{
  const engine=await speakQuestion(prompt,lang);
  if(automatic&&engine==='browser')toast(tr('Đang đọc câu hỏi bằng giọng trình duyệt.'));
  else if(engine==='mistral')toast(tr('Đang đọc bằng giọng dự phòng (Mistral).'));
  return engine;
 }catch(error){
  // A failed read must never block the exam flow.
  if(!automatic)toast(error.message,true);
  return 'failed';
 }
}
/* Bilingual rendering. Both languages are shown stacked so a candidate can read
   the Vietnamese wording and the English source side by side. When a question has
   no Vietnamese translation yet, only English is shown and a small hint explains
   why, rather than silently hiding the Vietnamese half. */
function hasVi(q,field){const v=q?.[field];return typeof v==='string'&&v.trim().length>0;}
function bilingualBlock({en,vi,enLabel='English',viLabel='Tiếng Việt',className='',as='p',lang='vi'}){
 if(!vi)return `<${as} class="${className}">${h(en)}</${as}>`;
 if(!String(en||'').trim())return `<${as} class="${className}" lang="${lang}">${h(vi)}</${as}>`;
 // Vietnamese first: it is the language the candidate is examined in; English follows as the source.
 return `<div class="bi-pair ${className}"><div class="bi-line bi-vi"><${as} lang="${lang}">${h(vi)}</${as}></div><div class="bi-line bi-en is-hidden" lang="en"><span class="bi-tag" lang="en">${h(enLabel)}</span><${as} lang="en">${h(en)}</${as}></div></div>`;
}
function vietnameseSourceQuestionHTML(q){
 const lesson=q.integrated?`TÍCH HỢP · BÀI ${q.lecture_ids.join(', ')}`:`BÀI ${String(q.lecture_ids?.[0]||1).padStart(2,'0')}`;
 const prompt=q.prompt_vi||q.task_vi||q.prompt_en||q.task_en||'';
 const promptHTML=inlineCode(prompt);
 const facts=(q.tables||[]).map(t=>t.kind==='schema'
  ?`<section class="v12-source-fact v12-source-schema"><h3>${h(t.caption_vi||`Lược đồ ${t.name}`)}</h3><span class="v12-source-fact-label">CÁC CỘT</span><div class="v12-source-columns">${(t.headers||[]).map(column=>`<code>${h(column)}</code>`).join('')}</div>${t.note_vi?`<p class="v12-source-note">${h(t.note_vi)}</p>`:''}<p class="v12-source-empty">Nguồn chỉ có lược đồ, không có dòng dữ liệu mẫu.</p></section>`
  :`<section class="v12-source-fact"><h3>${h(t.caption_vi||t.name||'Bảng dữ kiện')}</h3>${tableHTML(t)}</section>`).join('');
 const context=q.context_vi?`<section class="v12-source-fact"><h3>Tình huống</h3><p>${h(q.context_vi)}</p></section>`:'';
 const sqlTitle=q.question_form==='Tìm và sửa lỗi SQL'?'SQL cần sửa':'Câu lệnh SQL';
 const sql=q.optional_sql?`<section class="v12-source-fact v12-source-sql"><h3>${sqlTitle}</h3><pre class="sql">${h(q.optional_sql)}</pre></section>`:'';
 const glossary=q.glossary?.length?`<details class="v12-source-glossary"><summary>Chú giải · ${q.glossary.length} mục</summary><div class="v4-glossary-grid">${q.glossary.map(g=>`<div class="v4-term"><code>${h(g.field)}</code><span lang="vi">${h(g.vi)}</span></div>`).join('')}</div></details>`:'';
 const hasSupport=facts||context||sql||glossary;
 const gTag=C.normalizeQuestionGroup(q.question_group);
 return `<article class="v12-source-question${hasSupport?' has-support':''}"><header class="v12-source-meta"><span>${h(lesson)}</span>${gTag==='A'||gTag==='B'?`<span>NHÓM ${h(gTag)}</span>`:''}<span>${h(q.difficulty_label||'')}</span>${q.question_form?`<span>${h(q.question_form)}</span>`:''}</header><div class="v12-source-focus"><span>CÂU HỎI</span><h2 lang="vi">${promptHTML}</h2><small>${h(q.topic_vi||q.topic||'')}</small>${q.response_instructions_vi?`<div class="v12-source-answer-hint"><span>CÁCH TRẢ LỜI</span><p>${h(q.response_instructions_vi)}</p></div>`:''}</div>${hasSupport?`<section class="v12-source-support"><h3>Dữ kiện hỗ trợ</h3>${context}${facts?`<div class="v12-source-tables">${facts}</div>`:''}${sql}${glossary}</section>`:''}</article>`;
}
function structuredExamHTML(q){
 if(isVietnameseSourceQuestion(q))return vietnameseSourceQuestionHTML(q);
 const lesson=q.lecture_ids?.[0]||1;
 const lessonLabel=q.integrated?`TÍCH HỢP · BÀI ${q.lecture_ids.join(', ')}`:`BÀI ${String(lesson).padStart(2,'0')} · ${TOPICS[lesson-1]||'Tổng hợp'}`;
 const level=q.difficulty_label||'Vấn đáp';
 const labels='<div class="v4-case-eyebrow">'+h(lessonLabel)+' · '+h(level)+'</div>';
 const heading='<header class="v4-case-heading"><h2 lang="vi">'+h(q.title_vi||q.title_en)+'</h2><p lang="en" class="is-hidden">'+h(q.title_en)+'</p></header>';
 const bareFacts=q.tables?.length===1&&q.tables[0]?.name==='GivenFacts';
 const premise=bareFacts?'':`<section class="v4-premise"><h3>1. Tình huống</h3>${bilingualBlock({en:q.case_intro_en,vi:q.case_intro_vi,enLabel:'EN · Given facts',viLabel:'VI · Dữ kiện',as:'div'})}</section>`;
 const evidence=(q.tables||[]).map((t,i)=>`<section class="v4-evidence-table" data-kind="${h(t.kind||'')}">
   <h3>${i===0?'1':'+'}. ${h(t.caption_vi||t.name||'Bảng dữ liệu')}</h3>
   <p class="v4-caption-en is-hidden" lang="en">${h(t.caption_en||'Given evidence')}</p>
   ${tableHTML(t)}
   ${t.note_vi?`<p class="v4-table-footnote"><span lang="vi">${h(t.note_vi)}</span></p>`:''}
  </section>`).join('');
 const sql=q.optional_sql?`<section class="v4-evidence-table v4-sql-block"><h3>SQL được cung cấp</h3><pre class="sql">${h(q.optional_sql)}</pre></section>`:'';
 const vocabulary=q.glossary?.length?
  `<section class="v4-glossary"><h3>Chú giải ký hiệu / Data dictionary</h3>
    <div class="v4-glossary-grid">${q.glossary.map(g=>`<div class="v4-term">
     <code>${h(g.field)}</code><span lang="vi">${h(g.vi)}</span><small lang="en">${h(g.en)}</small>
    </div>`).join('')}</div></section>`:'';
 const task=`<section class="v4-student-task"><h3>2. Câu hỏi</h3>
  ${bilingualBlock({en:q.task_en,vi:q.task_vi,enLabel:'EN · Question',viLabel:'VI · Câu hỏi',as:'div'})}</section>`;
 const instructions=q.response_instructions?`<section class="v4-response-rule is-hidden"><h3>Cách trả lời</h3>
  ${bilingualBlock({en:q.response_instructions,vi:q.response_instructions_vi||'',as:'div'})}</section>`:'';
 return `<article class="v4-exam-case">${labels}${heading}${premise}<div class="v4-given-evidence">${evidence}</div>${sql}${vocabulary}${task}${instructions}</article>
 <div class="v11-voice-controls"><button type="button" data-act="speak-question" class="v11-voice-play">${tr('▶ Đọc câu hỏi')}</button>
 <button type="button" data-act="stop-speech" class="v11-voice-stop">${tr('■ Dừng đọc')}</button><small>${tr('Đọc tình huống và yêu cầu được hiển thị.')}</small></div>`;
}
function contentQuestion(q,language='en'){
 if(q.title_vi&&Array.isArray(q.tables)&&q.tables.length)return structuredExamHTML(q);
 const viPrompt=hasVi(q,'prompt_vi')?q.prompt_vi.trim():'';
 const viContext=hasVi(q,'context_vi')?q.context_vi.trim():'';
 const viInstr=hasVi(q,'response_instructions_vi')?q.response_instructions_vi.trim():'';
 const lec=q.lecture_ids?.[0]||1;
 const contextHTML=q.context||viContext?bilingualBlock({en:q.context,vi:viContext,enLabel:tr('Bối cảnh (EN)'),viLabel:tr('Bối cảnh'),className:'context'}):'';
 const promptHTML=bilingualBlock({en:q.prompt_en,vi:viPrompt,enLabel:'Question',viLabel:tr('Câu hỏi'),className:'prompt',as:'div'});
 const instructions=q.response_instructions||'Explain your reasoning and give one relevant example or verification check.';
 const instrHTML=`<div class="instructions">${ico('info')} ${viInstr?`<div class="bi-pair"><div class="bi-line bi-vi"><span class="bi-tag" lang="vi">VI</span><span lang="vi">${h(viInstr)}</span></div><div class="bi-line bi-en is-hidden"><span class="bi-tag" lang="en">EN</span><span lang="en">${h(instructions)}</span></div></div>`:h(instructions)}</div>`;
 const missing=!viPrompt?`<div class="bi-missing">${ico('info')} ${tr('Nguồn câu hỏi hiện chỉ có tiếng Việt.')}</div>`:'';
 const glossaryHTML=q.glossary?.length?`<section class="v4-glossary"><h3>${tr('Chú giải ký hiệu')}</h3><div class="v4-glossary-grid">${q.glossary.map(g=>`<div class="v4-term"><code>${h(g.field)}</code><span lang="vi">${h(g.vi)}</span></div>`).join('')}</div></section>`:'';
 return `<div class="v5-question-context"><span>${q.integrated?tr('TÍCH HỢP'):trf('BÀI {no}',{no:String(lec).padStart(2,'0')})}</span><strong>${h(q.difficulty_label||TOPICS[lec-1]||tr('Câu hỏi'))}</strong></div>${contextHTML}${promptHTML}${q.table?tableHTML(q.table,trf('Bảng dữ liệu của câu hỏi {id}',{id:q.id})):''}${q.optional_sql?`<pre class="sql">${h(q.optional_sql)}</pre>`:''}${q.diagram?diagramHTML(q.diagram):''}${glossaryHTML}${instrHTML}${missing}<div class="v11-voice-controls"><button type="button" data-act="speak-question" class="v11-voice-play">${tr('▶ Đọc câu hỏi')}</button><button type="button" data-act="stop-speech" class="v11-voice-stop">${tr('■ Dừng đọc')}</button><small>${tr('Chỉ đọc câu hỏi đang hiển thị.')}</small></div>`;
}
function tableHTML(t,caption=''){return `<div class="tablewrap"><table>${caption?`<caption>${h(caption)}</caption>`:''}<thead><tr>${(t.headers||[]).map(x=>`<th scope="col">${h(x)}</th>`).join('')}</tr></thead><tbody>${(t.rows||[]).map(r=>`<tr>${r.map(v=>`<td>${evidenceCell(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;}
function diagramHTML(d){return `<div class="diagram">${(d.nodes||[]).map((n,i)=>`${i?'<span aria-hidden="true">\u2192</span>':''}<span class="node">${h(n)}</span>`).join('')}</div>`;}
function examView(){
 const e=currentExam(),a=currentAttempt();if(a){attemptId=a.id;remember();}
 const wf=examWorkflowState(a,studentId,rollBusy),mMode=getMotionMode();
 let top=pagehead(tr(V.exam),tr('Mỗi sinh viên hai câu, thang điểm 10.'),btn('+ '+tr('Đợt thi'),'new-exam')+btn(tr('Mở màn chiếu'),'projector','','primary m-cta'));
 if(!S.exams.length)return top+`<section class="panel empty m-paper" data-reveal="exam-empty"><div class="big">${tr('Chưa có đợt thi')}</div><p>${tr('Tạo lớp và đợt thi để bắt đầu rút câu.')}</p><div class="btnrow">${btn(tr('+ Tạo lớp nhanh'),'new-class')}${btn(tr('Tạo đợt thi'),'new-exam','','primary m-cta')}</div></section>`;
 const students=S.students.filter(s=>s.class_name===e?.class_name);const shownStudents=students.filter(s=>!examStudentTerm||s.student_id===studentId||C.normalize(s.student_id+' '+s.full_name).includes(C.normalize(examStudentTerm)));
 top+=`<div class="v12-state-bar" role="status" aria-live="polite"><div class="v12-state-pill is-${wf.tone}"><span>${trf('Bước {n}',{n:h(wf.step)})}</span><strong>${h(wf.label)}</strong></div><div class="v12-mode-group" role="group" aria-label="${tr('Chế độ hiệu ứng rút đề')}"><span>${tr('Hiệu ứng')}</span>${[['focused',tr('Tức thì')],['balanced',tr('Cân bằng')],['showtime',tr('Sân khấu')]].map(([k,lbl])=>`<button type="button" class="v12-mode-btn ${mMode===k?'is-active':''}" data-act="set-motion-mode" data-mode="${k}" aria-pressed="${mMode===k}">${lbl}</button>`).join('')}</div></div>`;
 top+=`<section class="v8-exam-selectors m-panel" aria-label="${tr('Chọn đợt thi và sinh viên')}" data-reveal="exam-selectors"><div class="v8-picker-grid"><div class="v8-picker-field"><label for="exam-select">${tr('Đợt thi')}</label>${select('exam-select',S.exams.map(ex=>[ex.id,ex.name]),examId)}</div><div class="v8-picker-field"><label for="exam-student-find">${tr('Tìm sinh viên')}</label>${input('exam-student-find',examStudentTerm,tr('Mã hoặc họ tên'))}</div><div class="v8-picker-field"><label for="student-select">${tr('Sinh viên')}</label>${select('student-select',[['',tr('Chọn sinh viên...')],...shownStudents.map(st=>[st.student_id,st.student_id+' · '+st.full_name])],studentId)}</div></div><details class="v8-exam-options"><summary>${tr('Quy định &amp; thiết lập đề thi')} <span> ${trf('Bài {lectures} · {n}s/câu',{lectures:h(e.lectures.join(', ')),n:e.time_limit_seconds})}</span></summary><div class="v8-option-body"><p>${e.pair_mode==='ab'?tr('Rút 1 câu A + 1 câu B'):e.pair_mode==='any'?tr('Rút tự do (không bắt buộc A/B)'):tr('Rút linh hoạt tự động')} · ${e.allow_reuse?tr('Cho phép lặp có kiểm soát'):tr('Không lặp họ câu')} · ${e.allow_same_lecture?tr('Hai câu có thể cùng bài'):tr('Hai câu thuộc các bài khác nhau')}</p>${btn(tr('Kiểm tra sức chứa'),'capacity','','small')}${btn(tr('Chính sách lặp'),'reuse-policy','','small')}${btn('VI / EN','language','','small')}${btn(tr('Đặt lại kỳ thi'),'reset-exam','','small danger')}</div></details></section>`;
  if(!studentId)return top+`<section class="v12-ready m-panel" data-reveal="exam-ready"><div><h2>${tr('Chọn sinh viên để mở lượt thi.')}</h2><p>${tr('Hai câu — từ phạm vi ngân hàng đã chọn.')}</p><div class="v12-protocol"><div><b>01</b><span>${tr('Chọn sinh viên từ danh sách phía trên.')}</span></div><div><b>02</b><span>${tr('Rút Câu 1, chấm tối đa 5 điểm.')}</span></div><div><b>03</b><span>${tr('Mở Câu 2, chấm tối đa 5 điểm.')}</span></div><div><b>04</b><span>${tr('Hoàn tất và lưu tổng điểm /10.')}</span></div></div><div class="v12-ready-note">${ico('shield')} ${tr('Cặp câu được khóa khi bắt đầu rút đề.')}</div>${mode==='demo'?`<p class="tiny muted v12-ready-hint">${tr('Lớp demo dựng dữ liệu sinh viên giả lập.')}</p>`:''}</div><aside class="v12-ready-ticket m-paper"><span>${tr('Cấu trúc lượt thi')}</span><div class="v12-ready-pair"><div><b>01</b><strong>${tr('Câu 1 · 5đ')}</strong><small>${tr('Chấm tối đa 5')}</small></div><div><b>02</b><strong>${tr('Câu 2 · 5đ')}</strong><small>${tr('Mở khi cần')}</small></div></div><small>${tr('Hai câu khóa cùng lượt. Tổng điểm chốt khi hoàn tất.')}</small>${btn(tr('Chọn sinh viên'),'dashboard-pick-student','','primary m-cta')}</aside></section>`;
 const student=S.students.find(s=>s.student_id===studentId);if(!student)return top;
 top+=`<div class="examtoolbar"><div><div class="studentname">${h(student.full_name)}</div><div class="exammeta">${h(student.student_id)} \u00b7 ${h(student.class_name)} ${a?trf('· Lượt {n}',{n:a.attempt_no}):''}</div></div><div class="btnrow">${tag(tr(STATUS[a?.status||'PENDING']),a?.status==='COMPLETED'?'green':'')}${a?.assignments.length?btn(tr('Tạm hoãn'),'postpone','','small',a.status==='COMPLETED'||a.status==='ABSENT'):btn(tr('Vắng'),'absent','','small',a?.status==='ABSENT')}${btn(tr('Sinh viên tiếp →'),'next-student','','small')}</div></div>`;
 if(a?.status==='ABSENT')return top+`<section class="panel empty m-paper" data-reveal="exam-absent"><div class="big">${tr('Đã đánh dấu vắng')}</div>${btn(tr('Tạo lượt thi bổ sung'),'retake','','primary m-cta')}</section>`;
 if(!a?.assignments.length)return top+`<div class="c9-layout">`+casinoReadyPanel({studentName:student.full_name,studentId:student.student_id,approvedCount:C.qualityBank(S).length,flow:v4ExamFlow(a,student),course:{id:COURSE_META.label,title:COURSE_META.title,topics:TOPICS}})+`</div>`;
 if(a.status==='PAUSED')return top+note(tr('Lượt thi đang tạm hoãn. Cặp câu và điểm nháp được giữ nguyên.'),'warn')+btn(tr('Tiếp tục lượt thi'),'resume-attempt','','primary');
 const xs=C.activeAssignments(a),x=xs.find(x=>x.slot===a.visible_slot)||xs[0],q=x.snapshot,total=C.scoreTotal(x.scores,q.rubric),done=a.status==='COMPLETED';
 const s1=xs[0]?C.scoreTotal(xs[0].scores,xs[0].snapshot.rubric):null,s2=xs[1]?C.scoreTotal(xs[1].scores,xs[1].snapshot.rubric):null;
 const total10=(s1!==null&&s2!==null)?s1+s2:null;
 const quick5=[0,1,2,2.5,3,3.5,4,4.5,5];
 const quick10=[4,5,6,7,7.5,8,8.5,9,9.5,10];
 const replaced=a.assignments.filter(y=>y.slot===x.slot&&y.active===false);
 const replacedNote=replaced.length?`<div class="v8-replaced-info">${ico('info')} ${trf('Đã đổi từ câu <strong>{ids}</strong> ({why})',{ids:h(replaced.map(r=>r.snapshot.id).join(', ')),why:h(replaced.map(r=>r.replacement_reason||tr('Không có lý do')).join('; '))})}</div>`:'';
 top+=`<div class="c9-assigned-band"><span>${trf('Đã khóa đề · Câu {n} · <strong>{id}</strong>',{n:x.slot,id:h(q.id)})}</span><small>${trf('Bài {lectures} · ',{lectures:h((q.lecture_ids||[]).join(', '))})}${xs[1]?.exposed_at?tr('Đã mở cả 2 câu'):tr('Bấm Câu 2 để mở ngay khi cần')}</small></div>`;
 top+=`<div class="exam-progress"><div class="exam-phase ${xs[0].exposed_at?'is-done':'is-current'}"><span class="phase-label">${tr('Câu 1')} ${s1!==null?`(${s1}/5)`:''}</span></div><div class="exam-phase ${xs[1].exposed_at?'is-current':''}"><span class="phase-label">${tr('Câu 2')} ${s2!==null?`(${s2}/5)`:''}</span></div></div><div class="examgrid"><div class="exam-question-shell"><section class="questionhero m-panel"><div class="panelheader"><div class="slotnav">${xs.map(y=>{const yScore=C.scoreTotal(y.scores,y.snapshot.rubric),yg=C.normalizeQuestionGroup(y.snapshot.question_group);return btn(`${tr('Câu')} ${y.slot}${yg==='A'||yg==='B'?' / '+yg:''}${yScore!==null?` (${yScore}/5)`:''}`,'slot',`data-slot="${y.slot}"`,y.slot===x.slot?'selected':'',false);}).join('')}</div><div><div class="timer-caption">${tr('Thời gian trả lời')}</div><span class="timer" id="timer-value">02:00</span></div></div><div class="progressline">${h(q.id)} · ${trf('Bài {lectures}',{lectures:q.lecture_ids.join(' / ')})}${C.normalizeQuestionGroup(q.question_group)==='ALL'?'':` · ${trf('Nhóm {g}',{g:h(C.normalizeQuestionGroup(q.question_group))})}`}</div>${replacedNote}${contentQuestion(q,S.settings.language)}</section><div class="panel v12-answer-controls"><div class="btnrow">${done ? `<span class="tag green">${tr('Đã chốt điểm')}</span>` : x.timer.end_at===null  ? btn(`${ico('play')} ${tr('Bắt đầu trả lời')}`,'timer','data-action="start"','primary')  : btn(tr('Tạm dừng'),'timer','data-action="pause"')}${btn(tr('Đọc lại câu hỏi'),'speak-question','','ghost',done)}${btn(tr('Đổi câu có lý do'),'replace','','',done)}${x.slot===2?btn(tr('← Quay lại Câu 1'),'slot','data-slot="1"','ghost'):btn(tr('Sang Câu 2 →'),'slot','data-slot="2"','ghost')}<span class="tiny muted">${tr('Hết giờ không tự trừ điểm. Đồng hồ chỉ để giữ nhịp.')}</span></div></div>
 ${(()=>{const ansItems=C.questionAnswers(q);const fVi=String(q.optional_follow_up_vi||'').trim(),fEn=String(q.optional_follow_up||'').trim(),fDup=fVi&&fEn&&fVi===fEn;const alts=Array.isArray(q.acceptable_alternatives)?q.acceptable_alternatives.filter(Boolean):[];const refs=Array.isArray(q.source_refs)?q.source_refs:[];const mistakes=Array.isArray(q.common_misconceptions)?q.common_misconceptions.filter(Boolean):[];return `<details class="panel answerpanel m-panel" open><summary>${ico('shield')} ${tr('Đáp án kỳ vọng &amp; gợi mở')} <span class="v12-answer-badge">${tr('Chỉ giảng viên · Không hiện trên màn chiếu')}</span></summary><div class="answer-content">${ansItems.length?(ansItems.length===1?`<p class="v12-answer-single">${ansItems[0].vi?`<span class="bi-vi-text" lang="vi">${h(ansItems[0].vi)}</span>`:''}${ansItems[0].en?`${ansItems[0].vi?'<br>':''}<span lang="en">${h(ansItems[0].en)}</span>`:''}</p>`:`<ul class="plainlist">${ansItems.map(a=>`<li>${a.vi?`<span class="bi-vi-text" lang="vi">${h(a.vi)}</span>`:''}${a.en?`${a.vi?'<br>':''}<span lang="en">${h(a.en)}</span>`:''}</li>`).join('')}</ul>`):`<p class="tiny muted">${tr('Câu hỏi này chưa kèm đáp án kỳ vọng. Giảng viên vẫn chấm bình thường hoặc có thể bổ sung trong Ngân hàng câu hỏi.')}</p>`}${mistakes.length?note(tr('<b>Ngộ nhận:</b> ')+mistakes.map(h).join('; '),'warn'):''}${fVi||fEn?`<p class="tiny">${tr('<b>Gợi mở:</b>')} ${fVi?`<span class="bi-vi-text" lang="vi">${h(fVi)}</span>`:''}${fEn&&!fDup?`${fVi?' · ':''}<span lang="en">${h(fEn)}</span>`:''}</p>`:''}${alts.length?`<p class="tiny muted">${h(alts.join(' '))}</p>`:''}${refs.length?`<details><summary>${tr('Nguồn &amp; phiên bản')}</summary><p class="tiny">${h(refs.map(r=>typeof r==='string'?r:`${r.file} - ${r.location}`).join('; '))} · v${q.version}</p></details>`:''}</div></details>`;})()}</div>
 <section class="panel examgrade m-panel"><div class="panelheader"><h2>${tr('Chấm điểm nhanh (1 đầu điểm)')}</h2>${tag(done?tr('Đã chốt'):tr('Tự lưu nháp'),done?'green':'')}</div>
 <div class="v12-single-grade-box">
  <div class="v12-grade-box-head"><label for="single-score-pick">${trf('Điểm Câu {n} (thang 5)',{n:x.slot})}</label><strong class="v12-grade-pill">${total??'—'} <small>/ 5</small></strong></div>
  <div class="v12-quick-scores" role="group" aria-label="${trf('Chọn nhanh điểm Câu {n}',{n:x.slot})}">${quick5.map(v=>`<button type="button" class="v12-score-btn ${total===v?'is-active':''}" data-act="score-question" data-total="${v}" aria-pressed="${total===v}" ${done?'disabled':''}>${v}</button>`).join('')}</div>
  <div class="v8-rubric-action"><select id="single-score-pick" class="v8-score-choice" data-single-score-pick aria-label="${trf('Điểm Câu {n} trên 5',{n:x.slot})}" ${done?'disabled':''}><option value="null" ${total===null?'selected':''}>${tr('Chưa chấm')}</option>${Array.from({length:21},(_,k)=>k/4).map(n=>`<option value="${n}" ${total===n?'selected':''}>${trf('{n} / 5 điểm',{n:n.toFixed(2)})}</option>`).join('')}</select>${btn(tr('Tối đa 5/5'),'score-question','data-total="5"','v8-max-score',done||total===5)}</div>
 </div>
 <div class="v12-single-grade-box v12-total10-box">
  <div class="v12-grade-box-head"><label for="total10-score-pick" title="${tr('Chấm gộp: một đầu điểm duy nhất cho cả lượt, trên thang 10')}">${tr('Tổng lượt (thang 10)')}</label><strong class="v12-grade-pill">${total10??'—'} <small>/ 10</small></strong></div>
  <div class="v12-quick-scores" role="group" aria-label="${tr('Chọn nhanh tổng điểm thang 10')}">${quick10.map(v=>`<button type="button" class="v12-score-btn ${total10===v?'is-active':''}" data-act="score-total10" data-total10="${v}" aria-pressed="${total10===v}" ${done?'disabled':''}>${v}</button>`).join('')}</div>
  <div class="v8-rubric-action"><select id="total10-score-pick" class="v8-score-choice" data-total10-pick aria-label="${tr('Tổng điểm cả lượt trên 10')}" ${done?'disabled':''}><option value="null" ${total10===null?'selected':''}>${tr('Chọn tổng điểm /10 (tự chia Câu 1 &amp; Câu 2)...')}</option>${Array.from({length:41},(_,k)=>k/4).map(n=>`<option value="${n}" ${total10===n?'selected':''}>${trf('{n} / 10 điểm (Câu 1: {a} · Câu 2: {b})',{n:n.toFixed(2),a:(Math.round((n/2)*4)/4).toFixed(2),b:(n-Math.round((n/2)*4)/4).toFixed(2)})}</option>`).join('')}</select></div>
 </div>
 <details class="v12-rubric-details"><summary>${tr('Gợi ý tiêu chí &amp; chấm chi tiết 2/2/1 (tùy chọn)')}</summary><div class="v12-rubric-details-body">${q.rubric.map((r,i)=>`<div class="rubric"><div class="rubrichead"><h3>${i+1}. ${[tr('Độ chính xác'),tr('Lập luận'),tr('Ví dụ / kiểm chứng')][i]}</h3><span class="tiny">/${r.max}</span></div><p>${r.expected_vi?`<span class="bi-vi-text" lang="vi">${h(r.expected_vi)}</span><br><span lang="en">${h(r.expected)}</span>`:h(r.expected)}</p><div class="v8-rubric-action"><label for="score-choice-${i}">${tr('Điểm thành phần')}</label><select id="score-choice-${i}" class="v8-score-choice" data-score-pick="${i}" aria-label="${trf('Điểm tiêu chí {n}: {label}',{n:i+1,label:h(r.label)})}" ${done?'disabled':''}><option value="null" ${x.scores[i]===null?'selected':''}>${tr('Chưa chấm')}</option>${Array.from({length:Math.round(r.max*4)+1},(_,k)=>k/4).map(n=>`<option value="${n}" ${x.scores[i]===n?'selected':''}>${n.toFixed(2)} / ${r.max.toFixed(0)}</option>`).join('')}</select>${btn(tr('Tối đa'),'score',`data-index="${i}" data-score="${r.max}"`,'v8-max-score',done||x.scores[i]===r.max)}</div></div>`).join('')}</div></details>
 <div class="field"><label for="feedback">${tr(V.feedback)}</label><textarea id="feedback" data-assignment="${h(x.id)}" placeholder="${tr('Ghi chú nhanh (không bắt buộc)...')}\" ${done?'readonly':''}>${h(x.feedback)}</textarea><small id="save-indicator">${tr(V.saved)}</small></div><div class="btnrow">${!done&&!xs[1].exposed_at?btn(tr('Mở Câu 2 →'),'reveal','',total10!==null?'':'primary'):''}${!done?btn(tr('Chốt điểm & sinh viên tiếp →'),'complete','','positive m-cta',total10===null):btn(tr('Sửa điểm có lý do'),'amend','','small')}${done?btn(tr('Tạo lượt thi lại'),'retake','','small'):''}</div><div class="scorerow"><span>${tr(V.total)} ${trf('(Câu 1: {a} · Câu 2: {b})',{a:s1??'—',b:s2??'—'})}</span><span class="scorevalue">${total10??'\u2014'} <small>/ 10</small></span></div><p class="tiny muted">${done?tr('Đã hoàn tất. Sửa điểm sẽ ghi nhật ký.'):tr(tr('Chấm 1 đầu điểm /5 cho từng câu hoặc chấm gộp 1 đầu điểm /10 rồi bấm Chốt điểm.'))}</p></section></div><div class="v12-kbd-hint" aria-hidden="true"><span>${tr('Phím tắt phòng thi:')}</span><kbd>Space</kbd> ${tr('Đồng hồ')} <kbd>R</kbd> ${tr('Rút / mở câu')} <kbd>1</kbd><kbd>2</kbd> ${tr('Đổi câu')} <kbd>N</kbd> ${tr('SV tiếp')} <kbd>Ctrl+K</kbd> ${tr('Tìm nhanh')}</div>`;return top;
}
function gradesView(){const scoped=S.attempts.filter(a=>!gradeExam||a.exam_id===gradeExam);const entries=scoped.map(a=>{const xs=C.activeAssignments(a),one=xs[0],two=xs[1],s1=one?C.scoreTotal(one.scores,one.snapshot.rubric):null,s2=two?C.scoreTotal(two.scores,two.snapshot.rubric):null;return {a,r:[a.exam_snapshot.name,a.student_snapshot.class_name,a.student_id,a.student_snapshot.full_name,a.attempt_no,one?.snapshot.id??'',one?.snapshot.lecture_ids.join(';')??'',s1??'',two?.snapshot.id??'',two?.snapshot.lecture_ids.join(';')??'',s2??'',s1!==null&&s2!==null?s1+s2:'',a.status,xs.map(x=>x.feedback).filter(Boolean).join(' | '),a.completed_at??'']};});
 const dir=gradeSort.dir==='ascending'?1:-1;
 const numCmp=(x,y)=>dir*((x===''?-1:Number(x))-(y===''?-1:Number(y)));
 const filtered=entries.filter(({r})=>C.normalize(r[2]+' '+r[3]).includes(C.normalize(gradeSearch))).sort((x,y)=>{
  if(gradeSort.col==='exam')return dir*(viCollator.compare(x.r[0],y.r[0])||(Number(x.r[4])-Number(y.r[4])));
  if(gradeSort.col==='q1')return numCmp(x.r[7],y.r[7]);
  if(gradeSort.col==='q2')return numCmp(x.r[10],y.r[10]);
  if(gradeSort.col==='total')return numCmp(x.r[11],y.r[11]);
  if(gradeSort.col==='status')return dir*viCollator.compare(STATUS[x.r[12]]||x.r[12],STATUS[y.r[12]]||y.r[12]);
  return dir*(viCollator.compare(x.r[3],y.r[3])||viCollator.compare(x.r[2],y.r[2]));
 });
  const finalScores=entries.map(({r})=>r).filter(r=>r[12]==='COMPLETED'&&r[11]!=='').map(r=>Number(r[11]));
 const stats=C.summarizeGrades(finalScores),bins=stats.bins;
 const maxBin=Math.max(1,...bins),histLabels=['0 – <2','2 – <4','4 – <6','6 – <8','8 – 10'];
 const activeAttempts=scoped.filter(a=>a.status==='IN_PROGRESS'||a.status==='READY'||a.status==='PAUSED').length;
 const average=stats.avg===null?null:stats.avg.toFixed(2);
 return pagehead(tr(V.grades),tr('Điểm, nhận xét và lịch sử chấm; lượt thi lại không ghi đè.'),btn(tr('Xuất Excel'),'export-xlsx','','primary m-cta')+btn(tr('Xuất CSV'),'export-grades')+btn(tr('In bảng điểm'),'print-grades')+btn(tr('Chi tiết JSON'),'export-details'))+
 `<section class="panel v12-report-panel m-panel" data-reveal="grades-report"><div class="v12-report-head"><div><h2>${tr('Báo cáo điểm theo từng lượt thi')}</h2></div><span>${trf('{n} lượt đã chốt · thang điểm 10',{n:stats.count})}${stats.count?trf(' · Cao nhất {max} · Thấp nhất {min} · Đạt (≥5) {rate}%',{max:stats.max,min:stats.min,rate:stats.passRate}):''}</span></div><div class="v12-hist" role="img" aria-label="${tr('Phân bố điểm tổng kết của các lượt đã chốt')}">${bins.map((b,i)=>`<div class="v12-hist-col"><b>${b}</b><div class="v12-hist-bar"><i data-meter-h="${b?Math.max(6,Math.round(b/maxBin*100)):0}"></i></div><span>${histLabels[i]}</span></div>`).join('')}</div></section>`+
 `<div class="v12-summary" role="group" aria-label="${tr('Tổng quan bảng điểm')}" data-reveal="grades-summary"><div><span>${tr('Đã chốt điểm')}</span><strong>${stats.count}</strong><small>${activeAttempts?trf('{n} đang thi / tạm hoãn',{n:activeAttempts}):tr('Tất cả trong phạm vi')}</small></div><div><span>${tr('Điểm trung bình')}</span><strong>${average??'—'}<em>/ 10</em></strong><small>${stats.count?trf('Từ {min} đến {max}',{min:stats.min,max:stats.max}):tr('Chỉ tính lượt đã chốt')}</small></div><div><span>${tr('Tỷ lệ đạt (≥ 5.0)')}</span><strong>${stats.count?stats.passRate:'—'}<em>${stats.count?'%':''}</em></strong><small>${stats.count?trf('{a} / {b} lượt đạt',{a:stats.passCount,b:stats.count}):tr('Chưa có dữ liệu')}</small></div><div><span>${tr('Lượt đã ghi')}</span><strong>${scoped.length}</strong><small>${tr('Bao gồm đang thi &amp; vắng')}</small></div></div>`+
 `<section class="panel v12-table-panel m-panel" data-reveal="grades-table"><div class="filterbar">${select('grade-exam',[['',tr('Tất cả đợt thi')],...S.exams.map(e=>[e.id,e.name])],gradeExam,tr('Lọc theo đợt thi'))}${input('grade-search',gradeSearch,tr('Tìm sinh viên...'),'search',tr('Tìm sinh viên trong bảng điểm'))}</div><div class="tablewrap"><table class="v12-grades-table"><caption class="sr-only">${tr('Bảng điểm chi tiết các lượt thi vấn đáp')}</caption><thead><tr>${sortTh('sort-grades','student',tr('Sinh viên'),gradeSort)}${sortTh('sort-grades','exam',tr('Đợt / Lượt'),gradeSort)}${sortTh('sort-grades','q1',tr('Câu 1 /5'),gradeSort)}${sortTh('sort-grades','q2',tr('Câu 2 /5'),gradeSort)}${sortTh('sort-grades','total',tr('Tổng /10'),gradeSort)}${sortTh('sort-grades','status',tr('Trạng thái'),gradeSort)}<th scope="col"><span class="sr-only">Thao tác</span></th></tr></thead><tbody>${filtered.map(({r,a})=>{return `<tr><td><strong>${h(r[3])}</strong><br><small>${h(r[2])}<span class="v12-grade-class"> / ${h(r[1])}</span></small></td><td>${h(r[0])}<br><small>${trf('Lượt {n}',{n:r[4]})}</small></td><td>${r[7]===''?'\u2014':r[7]}<br><small class="muted">${h(r[5])}</small></td><td>${r[10]===''?'\u2014':r[10]}<br><small class="muted">${h(r[8])}</small></td><td><span class="grade-total">${r[11]===''?'\u2014':r[11]} <small>/10</small></span></td><td>${tag(tr(STATUS[r[12]]),r[12]==='COMPLETED'?'green':'amber')}</td><td>${btn(tr('Xem'),'open-attempt',`data-id="${h(a?.id)}"`,'small')}</td></tr>`;}).join('')}</tbody></table></div>${filtered.length?'':`<div class="empty"><p>${gradeSearch?trf('Không tìm thấy kết quả cho “{what}”.',{what:h(gradeSearch)}):tr(tr('Chưa có kết quả trong phạm vi này.'))}</p>${gradeSearch||gradeExam?btn(tr('Xóa bộ lọc'),'clear-grade-filters'):btn(tr('Mở phòng thi'),'nav','data-view="exam"')}</div>`}</section>`;
}
/* ---------- "Xóa dữ liệu" on the settings page ----------
 * The five scoped delete actions in one place. Each row states its exact scope and the
 * live record counts, so "clear the bank" cannot be mistaken for "empty the course". */
function dangerZoneHTML(){
 const count=n=>Number(n).toLocaleString('vi-VN');
 const q=C.clearQuestionsPlan(S),r=C.clearStudentsPlan(S),d=C.resetDrawHistoryPlan(S),e=currentExam(),x=e?C.resetExamPlan(S,e.id):null;
 const row=(title,scope,detail,act,disabled=false)=>`<li><div><strong>${title}</strong><span>${scope}</span><small>${detail}</small></div>${btn(title,act,'','small danger',disabled)}</li>`;
 const empty=!S.questions.length&&!S.students.length&&!S.exams.length&&!S.attempts.length;
 return `<section class="panel m-panel v12-danger-zone" data-reveal="backup-danger" aria-labelledby="danger-zone-title"><div class="v12-card-head"><h2 id="danger-zone-title">${tr('Xóa dữ liệu')}</h2><span class="tag red">${tr('Cần xác nhận')}</span></div><p>${tr('Mỗi nút chỉ xóa đúng phạm vi ghi bên dưới. Trước khi xóa, ứng dụng tự tải một bản sao hoàn tác; muốn lấy lại dữ liệu, dùng “Khôi phục từ bản sao”.')}</p><ul class="v12-danger-list">
  ${row(tr('Xóa toàn bộ câu hỏi'),tr('Chỉ ngân hàng câu hỏi hiện tại, kèm lịch sử quay.'),trf('{q} câu hỏi · {h} lượt trong lịch sử quay · giữ nguyên {s} sinh viên, {e} đợt thi, {a} lượt thi và toàn bộ điểm',{q:count(q.questions),h:count(q.history),s:count(q.studentsKept),e:count(q.examsKept),a:count(q.attemptsKept)}),'clear-questions',!q.questions)}
  ${row(tr('Xóa toàn bộ sinh viên'),tr('Sinh viên chưa có lượt thi, của một lớp hoặc của toàn bộ học phần. Sinh viên đã có lượt thi được giữ lại để bảo vệ điểm.'),trf('{a} / {b} sinh viên sẽ xóa · {k} giữ lại vì đã có lượt thi',{a:count(r.ids.length),b:count(r.total),k:count(r.kept)}),'clear-students',!r.ids.length)}
  ${row(tr('Đặt lại lịch sử quay'),tr('Danh sách các câu vừa quay và vòng quay hiện tại của bàn quay. Không xóa câu hỏi, lượt thi hay điểm.'),trf('{n} lượt trong lịch sử · ',{n:count(d.history)})+(d.cycle?trf('còn {n} câu trong vòng quay',{n:count(d.bag)}):tr('chưa quay vòng nào')),'reset-draw-history',!d.history&&!d.bag&&!d.last)}
  ${e
   ?row(tr('Đặt lại kỳ thi'),trf('Đợt thi đang chọn: «{name}». Xóa các lượt thi chưa hoàn tất; điểm đã chốt chỉ xóa khi bạn chọn thêm trong hộp thoại.',{name:h(e.name)}),trf('{u} lượt chưa hoàn tất · {c} lượt đã chốt điểm · {a} vắng',{u:count(x.unfinished),c:count(x.completed),a:count(x.absent)}),'reset-exam',!(x.unfinished||x.completed||x.absent))
   :row(tr('Đặt lại kỳ thi'),tr('Chưa chọn đợt thi. Mở Phòng thi và chọn đợt thi cần đặt lại.'),tr('0 lượt thi'),'reset-exam',true)}
  <li class="is-total"><div><strong>${tr('Làm trống học phần')}</strong><span>${trf('Xóa tất cả thông tin của {course} ({mode}): câu hỏi, sinh viên, đợt thi, lượt thi, điểm và nhật ký.',{course:h(COURSE_META.label),mode:mode==='demo'?tr('chế độ dùng thử'):tr('dữ liệu thật')})}</span><small>${count(S.questions.length)} câu hỏi · ${count(S.students.length)} sinh viên · ${count(S.exams.length)} đợt thi · ${count(S.attempts.length)} lượt thi · ${count(S.audit.length)} nhật ký</small></div>${btn(tr('Làm trống học phần'),'reset-workspace','','danger',empty)}</li>
 </ul></section>`;
}
function backupView(){return pagehead(tr(V.backup),tr('Xuất bản sao JSON độc lập; dữ liệu trình duyệt có thể bị xóa.'))+
 `<div class="v12-settings-grid" data-reveal="backup-grid"><section class="panel m-panel"><div class="v12-card-head"><h2>${tr('Sao lưu toàn bộ')}</h2></div><p>${tr('Bao gồm ngân hàng, lớp, đợt thi, câu đã rút, điểm và nhật ký. Định dạng v2 có mã kiểm tra SHA-256; khi khôi phục, ứng dụng xem trước, xác thực và tự tạo bản sao hoàn tác trước khi áp dụng.')}</p><div class="summaryrow"><span>${tr('Lần xuất gần nhất')}</span><strong class="tiny">${S.settings.last_backup_export?h(new Date(S.settings.last_backup_export).toLocaleString('vi-VN')):tr('Chưa xuất')}</strong></div><div class="btnrow">${btn(tr('Tải bản sao JSON'),'export-backup','','primary')}${btn(tr('Khôi phục từ bản sao'),'restore')}</div>${note(tr('Việc xuất chỉ tạo file tải xuống; hãy kiểm tra file đã lưu thành công. Không gửi file chứa điểm và đáp án cho sinh viên.'),'warn')}</section>
 <section class="panel m-panel" data-reveal="backup-settings"><div class="v12-card-head"><h2>${tr('Giảng viên & hiển thị')}</h2></div>${field(tr('Tên người chấm'),input('examiner',S.settings.examiner))}${field(tr('Ngôn ngữ câu hỏi'),select('settings-language',[['vi',tr('Tiếng Việt')],['en',tr('Tiếng Anh nếu có bản dịch')]],S.settings.language))}${btn(tr(V.save),'save-settings')}${COURSE_ID==='HSB3102E'?`<p class="tiny muted">${tr('Bộ 500 câu hiện có nội dung tiếng Việt; bản tiếng Anh chưa có trong nguồn.')}</p>`:''}</section></div>
 ${dangerZoneHTML()}<section class="panel m-panel" data-reveal="backup-storage"><div class="v12-card-head"><h2>${tr('Lưu trữ & giới hạn')}</h2></div><div class="v12-storage"><div><h3>${tr('Dữ liệu gắn với trình duyệt')}</h3><p>${tr('Dữ liệu được lưu theo địa chỉ truy cập hiện tại:')}</p><code>${h(location.origin)}</code><p class="tiny muted">Dùng cùng địa chỉ/cổng mỗi lần. Đổi máy hoặc trình duyệt cần khôi phục từ bản sao. Không dùng chế độ ẩn danh để thi thật.</p>${btn(tr('Yêu cầu lưu trữ bền vững'),'persist','','small')}${btn(tr('Kiểm tra lưu trữ'),'storage-health','','small')}</div><div><h3>${tr('Trách nhiệm của giảng viên')}</h3><p>${tr('Màn hình trình chiếu chỉ dùng trong phòng thi có giám sát. Không chia sẻ ứng dụng cho sinh viên trên máy riêng: mã nguồn và ngân hàng chạy phía trình duyệt không phải bí mật.')}</p><p class="tiny muted">Nhật ký cục bộ hỗ trợ đối soát, không phải bằng chứng chống sửa tuyệt đối.</p></div></div></section>
 <section class="panel m-panel" data-reveal="backup-audit"><div class="v12-card-head"><h2>${tr('Nhật ký thao tác')}</h2><span class="v12-audit-count">${trf('{n} sự kiện',{n:S.audit.length})}</span>${btn(tr('Xuất nhật ký'),'export-audit','','small')}</div><div class="tablewrap"><table class="v12-audit-table"><caption class="sr-only">${tr('Nhật ký 30 thao tác gần nhất trong hệ thống')}</caption><thead><tr><th scope="col">${tr('Thời gian')}</th><th scope="col">${tr('Người thực hiện')}</th><th scope="col">${tr('Thao tác')}</th><th scope="col">${tr('Tham chiếu')}</th></tr></thead><tbody>${S.audit.slice(-30).reverse().map(e=>`<tr><td>${h(new Date(e.at).toLocaleString('vi-VN'))}</td><td>${h(e.actor)}</td><td class="audit-item" title="${h(e.type)}">${h(tr(auditLabel(e.type)))}</td><td class="tiny">${h(e.details.attempt_id||e.details.id||e.details.question_count||'')}</td></tr>`).join('')}</tbody></table></div><p class="tiny muted">${trf('Hiển thị 30 thao tác gần nhất / {n} thao tác được lưu.',{n:S.audit.length})}</p></section>`;}
/* Templates tab: downloadable sample files plus the two import entry points. */
function templatesSampleStudents(){return [['student_id','full_name','class_name'],['00001','Nguyễn Văn An','LOP-A'],['00002','Trần Thị Bình','LOP-A'],['00003','Lê Minh Châu','LOP-B']];}
function templatesSampleQuestions(){
 /* The JSON sample carries the same content as the spreadsheet columns, decoded into the
    typed shape parseBank() validates (lecture_ids as numbers, rubric as objects, ...). */
 const headers=C.questionTemplateRows()[0],col=(row,name)=>row[headers.indexOf(name)];
 return C.questionTemplateRows().slice(1).map(row=>({id:col(row,'id'),family_id:col(row,'family_id'),lecture_ids:String(col(row,'lecture_ids')).split(';').map(Number),question_group:col(row,'question_group'),difficulty_band:col(row,'difficulty_band'),prompt_en:col(row,'prompt_en'),prompt_vi:col(row,'prompt_vi'),context:col(row,'context'),expected_key_points:JSON.parse(col(row,'expected_key_points_json')),rubric:JSON.parse(col(row,'rubric_json')),source_refs:JSON.parse(col(row,'source_refs_json')),time_limit_seconds:Number(col(row,'time_limit_seconds')),integrated:col(row,'integrated')==='true',max_score:JSON.parse(col(row,'rubric_json')).reduce((n,r)=>n+r.max,0)}));
}
function templatesView(){
 const studentRows=templatesSampleStudents(),questionRows=templatesSampleQuestions(),headers=C.QUESTION_HEADERS;
 const preview=`<div class="tablewrap"><table><caption>${trf('Ba cột bắt buộc của tệp danh sách sinh viên (ví dụ {n} dòng)',{n:studentRows.length-1})}</caption><thead><tr>${studentRows[0].map(x=>`<th scope="col">${h(x)}</th>`).join('')}</tr></thead><tbody>${studentRows.slice(1).map(r=>`<tr>${r.map(v=>`<td>${h(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
 return pagehead(tr('Biểu mẫu'),tr('Tải tệp mẫu đúng cột hoặc xem trước tệp có sẵn rồi nhập.'))+
  `<div class="v12-settings-grid sa-templates-grid" data-reveal="templates-grid">
  <section class="panel m-panel" data-reveal="templates-download"><div class="v12-card-head"><h2>${tr('Tải tệp mẫu')}</h2><span class="sa-badge-outline">${tr('Tải về')}</span></div><p>${tr('Tệp mẫu dùng đúng tên cột hệ thống đọc. Điền thêm dòng rồi nhập lại ở mục Nhập dữ liệu bên dưới.')}</p>
   <div class="tablewrap"><table><caption>${tr('Các tệp mẫu có thể tải về và nơi dùng lại tệp đó')}</caption><thead><tr><th scope="col">${tr('Tệp mẫu')}</th><th scope="col">${tr('Dùng cho')}</th><th scope="col">${tr('Tải')}</th></tr></thead><tbody>
   <tr><td><strong>Danh sách sinh viên</strong><br><small class="muted">CSV · ${studentRows[0].length} cột</small></td><td>${tr('Nhập danh sách lớp ở mục')} <b>${tr('Nhập dữ liệu')}</b> ${tr('bên dưới.')}</td><td>${btn(tr('Tải mẫu CSV'),'template-download-students-csv','title="Tải mẫu CSV danh sách sinh viên" aria-label="Tải mẫu CSV danh sách sinh viên"','small')}</td></tr>
   <tr><td><strong>Ngân hàng câu hỏi</strong><br><small class="muted">CSV · ${headers.length} cột</small></td><td>${tr('Nhập ngân hàng câu hỏi (CSV hoặc Excel).')}</td><td>${btn(tr('Tải mẫu CSV'),'template-download-bank-csv','title="Tải mẫu CSV ngân hàng câu hỏi" aria-label="Tải mẫu CSV ngân hàng câu hỏi"','small')}</td></tr>
   <tr><td><strong>Ngân hàng câu hỏi</strong><br><small class="muted">Excel .xlsx</small></td><td>${tr('Nhập ngân hàng câu hỏi bằng bảng tính.')}</td><td>${btn(tr('Tải mẫu Excel'),'template-download-bank-xlsx','title="Tải mẫu Excel ngân hàng câu hỏi" aria-label="Tải mẫu Excel ngân hàng câu hỏi"','small')}</td></tr>
   <tr><td><strong>Ngân hàng câu hỏi</strong><br><small class="muted">JSON</small></td><td>${tr('Nhập ngân hàng câu hỏi dạng JSON có cấu trúc.')}</td><td>${btn(tr('Tải mẫu JSON'),'template-download-bank-json','title="Tải mẫu JSON ngân hàng câu hỏi" aria-label="Tải mẫu JSON ngân hàng câu hỏi"','small')}</td></tr>
   </tbody></table></div>
   ${note(trf('Tệp mẫu câu hỏi có {n} câu ví dụ để đối chiếu định dạng. Xóa các dòng ví dụ nếu chỉ muốn nhập câu của bạn; cột question_group có thể để trống hoặc ghi ALL.',{n:questionRows.length}),'ok')}
  </section>
  <section class="panel m-panel" data-reveal="templates-upload"><div class="v12-card-head"><h2>${tr('Nhập dữ liệu')}</h2><span class="sa-badge-outline">${tr('Tải lên')}</span></div><p>${tr('Chọn tệp trên máy — hệ thống xem trước số dòng hợp lệ và lỗi trước khi ghi.')}</p>
   <div class="btnrow">${btn(tr('Nhập danh sách sinh viên'),'import-students','','primary')}${btn(tr('Nhập ngân hàng câu hỏi'),'import-bank','','primary')}</div>
   <ul class="plainlist"><li><b>${tr('Danh sách sinh viên')}</b>: ${tr('.csv hoặc .xlsx, bắt buộc đủ ba cột')} <code>student_id</code>, <code>full_name</code>, <code>class_name</code>.</li><li><b>${tr('Ngân hàng câu hỏi')}</b>: ${tr('.csv, .xlsx hoặc .json. Giữ nguyên tên cột của tệp mẫu.')}</li><li>${tr('Kiểm tra bản xem trước trước khi xác nhận; dữ liệu trùng mã sẽ không bị ghi đè nếu bạn không chọn.')}</li></ul>
   ${preview}
   ${note(tr('Dữ liệu chỉ lưu trong trình duyệt này. Xuất bản sao JSON sau mỗi buổi thi để không mất dữ liệu khi xóa dữ liệu trang.'),'warn')}
  </section></div>`;
}
function bindForms(){
 $('#course-picker')?.addEventListener('change',e=>{if(e.target.value!==COURSE_ID)switchCourse(e.target.value);});
 document.querySelectorAll('[data-score-pick]').forEach(control=>control.addEventListener('change',async()=>{
  const score=control.value,index=control.dataset.scorePick;
  try{await action('score',{dataset:{score,index}});}catch(error){toast(error.message,true);render();}
 }));
 document.querySelectorAll('[data-single-score-pick]').forEach(control=>control.addEventListener('change',async()=>{
  try{await action('score-question',{dataset:{total:control.value}});}catch(error){toast(error.message,true);render();}
 }));
 document.querySelectorAll('[data-total10-pick]').forEach(control=>control.addEventListener('change',async()=>{
  if(control.value==='null')return;
  try{await action('score-total10',{dataset:{total10:control.value}});}catch(error){toast(error.message,true);render();}
 }));
 for(const [id,key] of [['bank-search','search'],['bank-lecture','lecture'],['bank-group','group'],['bank-status','status']]){
  const e=document.getElementById(id);if(e)e.addEventListener(id==='bank-search'?'input':'change',()=>{filter[key]=e.value;filter.page=0;render();});
 }
 $('#students-search')?.addEventListener('input',e=>{studentsSearch=e.target.value;studentPage=0;render();});
 $('#students-class')?.addEventListener('change',e=>{studentsClass=e.target.value;studentPage=0;render();});
 $('#students-status')?.addEventListener('change',e=>{studentsStatus=e.target.value;studentPage=0;render();});
 $('[data-quick-add-form]')?.addEventListener('submit',async e=>{e.preventDefault();await action('quick-add-question',e.currentTarget);});
 $('#grade-search')?.addEventListener('input',e=>{gradeSearch=e.target.value;render();});
 $('#grade-exam')?.addEventListener('change',e=>{gradeExam=e.target.value;render();});
 $('#exam-student-find')?.addEventListener('input',e=>{examStudentTerm=e.target.value;render();});
 $('#exam-select')?.addEventListener('change',async e=>{const next=e.target.value;try{await flushFeedback();}catch(err){e.target.value=examId;toast(err.message,true);return;}examId=next;studentId='';attemptId='';examStudentTerm='';remember();render();publish();});
 $('#student-select')?.addEventListener('change',async e=>{const next=e.target.value;try{await flushFeedback();}catch(err){e.target.value=studentId;toast(err.message,true);return;}studentId=next;attemptId='';remember();render();publish();});
 $('#select-page')?.addEventListener('change',e=>{const pageSize=filter.groupBy==='all'?25:120;filteredQuestions().slice(filter.page*pageSize,(filter.page+1)*pageSize).forEach(q=>e.target.checked?selected.add(q.id):selected.delete(q.id));render();});
 document.querySelectorAll('[data-select-q]').forEach(e=>e.addEventListener('change',()=>{e.checked?selected.add(e.dataset.selectQ):selected.delete(e.dataset.selectQ);render();}));
 $('#feedback')?.addEventListener('input',()=>{
  if(currentAttempt()?.status==='COMPLETED')return;
  clearTimeout(feedbackTimer);const el=$('#save-indicator');if(el)el.textContent='\u0110ang l\u01b0u...';
  const a=currentAttempt(),x=C.activeAssignments(a).find(x=>x.slot===a.visible_slot),text=$('#feedback').value,rev=a.revision;
  feedbackTimer=setTimeout(async()=>{await write(s=>C.saveGrade(s,a.id,x.id,x.scores,text,rev),'');},600);
 });
}
function questionModal(id){
 const exists=S.questions.find(q=>q.id===id),q=C.clone(exists||C.blankQuestion());
 const qGroup=C.normalizeQuestionGroup(q.question_group);
 const qualityWarnings=COURSE_ID==='HSB3102E'?C.assessmentQualityIssues(q,COURSE_ID):[];
 const archived=q.review_status==='ARCHIVED';
 const primaryPrompt=q.prompt_vi?.trim()?q.prompt_vi:(q.prompt_en||'');
 const lecOptions=TOPICS.length===1&&TOPICS[0]==='Tất cả câu hỏi'
  ?`<p class="tiny muted">Học phần này đang gom chung <b>Tất cả câu hỏi</b> (không cần chọn bài).</p><input type="hidden" id="q-lectures" value="1">`
  :`<div class="v12-lec-checks">${TOPICS.map((t,i)=>`<label class="v12-lec-chip"><input type="checkbox" name="q-lec-pick" value="${i+1}" ${(q.lecture_ids||[1]).includes(i+1)?'checked':''}><span>Bài ${String(i+1).padStart(2,'0')}${t&&t!=='Tất cả câu hỏi'?' · '+h(t):''}</span></label>`).join('')}</div><input type="hidden" id="q-lectures" value="${h((q.lecture_ids||[1]).join(','))}">`;
 const body=`<div class="btnrow">${exists?tag(q.id)+tag(q.review_status==='APPROVED'?tr('Sẵn sàng'):q.review_status==='ARCHIVED'?tr('Lưu trữ'):tr('Nháp'))+tag('v'+q.version):tag(tr('Câu mới'))}</div>
 ${archived?note(tr('Câu này đang lưu trữ · bấm “Lưu và sử dụng” để đưa lại vào ngân hàng rút đề.'),'warn'):''}
 ${COURSE_ID==='HSB3102E'&&qualityWarnings.length?note(`Góp ý (không chặn rút đề): ${qualityWarnings.map(h).join(' · ')}`,'warn'):''}
 ${q.reference_mcq?note('<b>Blooket reference:</b> '+h(q.reference_mcq.question)+'<br>'+q.reference_mcq.answers.map((x,i)=>`${i+1}. ${h(x)}`).join('<br>')+'<br>Correct: '+h(q.reference_mcq.correct),'warn'):''}
 ${q.title_en&&q.tables?.length?`<details class="v4-editor-preview"><summary>Xem trước đề sinh viên</summary>${structuredExamHTML(q)}</details>`:''}
 <div class="formgrid">
  <div class="full">${field(tr('Nội dung câu hỏi'),`<textarea id="q-main-prompt" rows="4" placeholder="Nhập câu hỏi bằng tiếng Việt hoặc tiếng Anh...">${h(primaryPrompt)}</textarea>`,'Chỉ cần 1 ô này là đủ để lưu và rút đề ngay.')}</div>
  <div class="full">${field(tr('Đáp án kỳ vọng / Gợi ý trả lời (chỉ giảng viên — tùy chọn)'),`<textarea id="q-answer" rows="3" placeholder="Có thể bỏ trống nếu không kèm đáp án. Mỗi dòng một ý chính.">${h(C.questionAnswers(q).map(a=>a.vi||a.en).join('\n'))}</textarea>`,'Chỉ hiển thị trên màn hình giảng viên; không bao giờ hiện trên màn chiếu sinh viên.')}</div>
  <div class="full">${field(tr('Gắn vào bài học (tùy chọn — chọn 1 hoặc nhiều)'),lecOptions)}</div>
  ${field(tr('Chủ đề / Tag (tùy chọn)'),input('q-topic',q.topic_vi||q.topic||'','VD: Chương 1, SQL, Khởi động'))}
  ${field(tr('Thời gian trả lời (giây)'),input('q-time',q.time_limit_seconds||120,'120','number'))}
  ${field(tr('Mức độ'),select('q-difficulty',[['standard','Cơ bản (Standard)'],['stretch','Nâng cao (Stretch)']],q.difficulty_band||'standard'))}
  ${field(tr('Phân nhóm (tùy chọn)'),select('q-group',[['ALL','Chung (Không chia A/B)'],['A','Nhóm A'],['B','Nhóm B']],qGroup),'Để mặc định nếu bạn không cần quản lý cặp A/B.')}
 </div>
 <details class="v12-adv-details"><summary>Tùy chọn nâng cao: song ngữ EN/VI, bối cảnh, bảng dữ kiện, rubric chi tiết</summary>
  <div class="formgrid">
   <div class="full">${field(tr('Câu hỏi tiếng Anh (EN)'),`<textarea id="q-prompt" rows="3">${h(q.prompt_en)}</textarea>`)}</div>
   <div class="full">${field(tr('Bản dịch tiếng Việt (VI)'),`<textarea id="q-vi" rows="3">${h(q.prompt_vi)}</textarea>`)}</div>
   ${field(tr('Mã họ câu hỏi (family_id)'),input('q-family',q.family_id),'Để tự động nếu không cần ghép cặp.')}
   <div class="full">${field(tr('Tiêu đề EN'),input('q-title-en',q.title_en||''))}</div>
   <div class="full">${field(tr('Tiêu đề VI'),input('q-title-vi',q.title_vi||''))}</div>
   <div class="full">${field(tr('Tình huống đầy đủ (EN)'),`<textarea id="q-case-en" rows="3">${h(q.case_intro_en||'')}</textarea>`)}</div>
   <div class="full">${field(tr('Tình huống đầy đủ (VI)'),`<textarea id="q-case-vi" rows="3">${h(q.case_intro_vi||'')}</textarea>`)}</div>
   <div class="full">${field(tr('Câu hỏi cụ thể (EN)'),`<textarea id="q-task-en" rows="2">${h(q.task_en||'')}</textarea>`)}</div>
   <div class="full">${field(tr('Câu hỏi cụ thể (VI)'),`<textarea id="q-task-vi" rows="2">${h(q.task_vi||'')}</textarea>`)}</div>
   <div class="full">${field(tr('Bối cảnh / dữ kiện (EN)'),`<textarea id="q-context" rows="2">${h(q.context||'')}</textarea>`)}</div>
   <div class="full">${field(tr('Bối cảnh / dữ kiện (VI)'),`<textarea id="q-context-vi" rows="2">${h(q.context_vi||'')}</textarea>`)}</div>
   <div class="full">${field(tr('Hướng dẫn trả lời (EN)'),`<textarea id="q-instr" rows="2">${h(q.response_instructions||'')}</textarea>`)}</div>
   <div class="full">${field(tr('Hướng dẫn trả lời (VI)'),`<textarea id="q-instr-vi" rows="2">${h(q.response_instructions_vi||'')}</textarea>`)}</div>
   <div class="full">${field(tr('Bảng dữ kiện (JSON)'),`<textarea id="q-tables" rows="5">${h(JSON.stringify(q.tables||[],null,2))}</textarea>`)}</div>
   <div class="full">${field(tr('Chú giải (JSON)'),`<textarea id="q-glossary" rows="3">${h(JSON.stringify(q.glossary||[],null,2))}</textarea>`)}</div>
  </div>
  <h3>Rubric 5 điểm (tùy chọn)</h3>
  ${[0,1,2].map(i=>field(`${['Độ chính xác /2','Lập luận /2','Ví dụ, kiểm chứng /1'][i]}`,`<textarea id="q-rubric-${i}" rows="2">${h(q.rubric?.[i]?.expected||'')}</textarea>`)).join('')}
  ${[0,1,2].map(i=>field(`${['Độ chính xác /2','Lập luận /2','Ví dụ, kiểm chứng /1'][i]} — VI`,`<textarea id="q-rubric-vi-${i}" rows="2">${h(q.rubric?.[i]?.expected_vi||'')}</textarea>`)).join('')}
  ${field(tr('Ngộ nhận thường gặp (mỗi dòng một ý)'),`<textarea id="q-mistakes" rows="2">${h((q.common_misconceptions||[]).join('\n'))}</textarea>`)}
  ${field(tr('Nguồn tham khảo (JSON array)'),`<textarea id="q-sources" rows="2">${h(JSON.stringify(q.source_refs||[],null,2))}</textarea>`)}
 </details>
 <details class="v12-adv-details"><summary>Nâng cao: xem / sửa toàn bộ JSON</summary><textarea id="q-json" rows="10">${h(JSON.stringify(q,null,2))}</textarea>${btn(tr('Áp dụng JSON'),'apply-question-json','','small')}</details>`;
 modal(exists?'Chỉnh sửa câu hỏi':'Thêm câu hỏi mới',body,[btn(tr('Lưu nháp'),'save-question','data-status="DRAFT"'),btn(tr('Lưu và sử dụng'),'save-question','data-status="APPROVED"','positive'),...(exists?[btn(tr('Nhân bản'),'duplicate-question','data-id="'+h(q.id)+'"'),btn(tr('Lưu trữ'),'save-question','data-status="ARCHIVED"','danger')]:[])]);
 dialog.question=q;dialog.originalVersion=exists?.version??null;
}
function collectQuestion(){
 const q=C.clone(dialog.question);
 const mainPrompt=$('#q-main-prompt')?.value.trim()||'';
 const rawEn=$('#q-prompt')?.value.trim()||'';
 const rawVi=$('#q-vi')?.value.trim()||'';
 const oldMain=(q.prompt_vi?.trim()?q.prompt_vi:q.prompt_en||'').trim();
 if(mainPrompt&&mainPrompt!==oldMain){
  const hasViChars=/[ăâđêôơưáàảãạắằẳẵặấầẩẫậéèẻẽẹếềểễệíìỉĩịóòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵ]/i.test(mainPrompt);
  if(hasViChars){q.prompt_vi=mainPrompt;q.prompt_en=rawEn||mainPrompt;}
  else{q.prompt_en=mainPrompt;q.prompt_vi=rawVi;}
 }else{
  q.prompt_en=rawEn||mainPrompt||rawVi;
  q.prompt_vi=rawVi||mainPrompt;
 }
 const picked=[...document.querySelectorAll('[name=q-lec-pick]:checked')].map(el=>Number(el.value));
 q.lecture_ids=picked.length?picked:C.parseLectureIds($('#q-lectures')?.value||'1',TOPICS.length);
 q.integrated=q.lecture_ids.length>1;
 q.topic_vi=$('#q-topic')?.value.trim()||'';
 q.topic=q.topic_vi||q.topic||'';
 q.family_id=$('#q-family')?.value.trim()||q.family_id||C.uid('F');
 q.question_group=C.normalizeQuestionGroup($('#q-group')?.value||'ALL');
 q.difficulty_band=$('#q-difficulty')?.value||'standard';
 q.time_limit_seconds=Math.max(30,Math.min(900,Number($('#q-time')?.value||120)));
 q.context=$('#q-context')?.value||'';
 q.context_vi=$('#q-context-vi')?.value.trim()??'';
 q.response_instructions=$('#q-instr')?.value.trim()??'';
 q.response_instructions_vi=$('#q-instr-vi')?.value.trim()??'';
 const prevRubric=Array.isArray(q.rubric)&&q.rubric.length===3?q.rubric:[{},{},{}];
 const prevVi=prevRubric.map(r=>r.expected_vi||'');
 const rubricInputs=[0,1,2].map(i=>({label:['Accuracy','Reasoning','Example / verification'][i],max:[2,2,1][i],expected:($(`#q-rubric-${i}`)?.value||'').trim(),expected_vi:($(`#q-rubric-vi-${i}`)?.value||prevVi[i]||'').trim()}));
 const hasRubricContent=rubricInputs.some(r=>r.expected||r.expected_vi);
 q.rubric=hasRubricContent?rubricInputs:(Array.isArray(q.rubric)&&q.rubric.length===3?q.rubric:[]);
 const answerLines=($('#q-answer')?.value||'').split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
 const origAnswerText=C.questionAnswers(dialog.question).map(a=>a.vi||a.en).join('\n').trim();
 if(answerLines.join('\n').trim()!==origAnswerText){
  if(answerLines.length){
   const hasViAns=answerLines.some(l=>/[ăâđêôơưáàảãạắằẳẵặấầẩẫậéèẻẽẹếềểễệíìỉĩịóòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵ]/i.test(l));
   if(hasViAns){q.expected_key_points_vi=answerLines;q.expected_key_points=answerLines;}
   else{q.expected_key_points=answerLines;q.expected_key_points_vi=[];}
  }else{
   q.expected_key_points=[];
   q.expected_key_points_vi=[];
  }
 }else if(!answerLines.length&&hasRubricContent){
  q.expected_key_points=rubricInputs.map(r=>r.expected).filter(Boolean);
  q.expected_key_points_vi=rubricInputs.map(r=>r.expected_vi).filter(Boolean);
 }
 q.title_en=$('#q-title-en')?.value.trim()||'';
 q.title_vi=$('#q-title-vi')?.value.trim()||'';
 q.case_intro_en=$('#q-case-en')?.value.trim()||'';
 q.case_intro_vi=$('#q-case-vi')?.value.trim()||'';
 q.task_en=$('#q-task-en')?.value.trim()||'';
 q.task_vi=$('#q-task-vi')?.value.trim()||'';
 try{q.tables=JSON.parse($('#q-tables')?.value||'[]');}catch{throw Error('Bảng dữ kiện (JSON) không hợp lệ.');}
 try{q.glossary=JSON.parse($('#q-glossary')?.value||'[]');}catch{throw Error('Chú giải (JSON) không hợp lệ.');}
 if(q.title_en&&q.case_intro_en&&q.task_en){
  q.prompt_en=q.case_intro_en+'\n\n'+q.task_en;
  if(q.case_intro_vi&&q.task_vi)q.prompt_vi=q.case_intro_vi+'\n\n'+q.task_vi;
 }
 q.common_misconceptions=($('#q-mistakes')?.value||'').split('\n').filter(Boolean);
 try{q.source_refs=JSON.parse($('#q-sources')?.value||'[]');}catch{throw Error('Nguồn tham khảo (JSON) không hợp lệ.');}
 if((q.prompt_en||q.prompt_vi)&&q.prompt_en.trim())q.conversion_required=false;
 if(!q.prompt_en&&!q.prompt_vi)throw Error('Vui lòng nhập nội dung câu hỏi.');
 return q;
}
function newClassModal(){
 modal(tr('Tạo lớp học mới'),`<p class="muted">Chỉ cần nhập tên lớp. Bạn có thể dán danh sách sinh viên ngay bên dưới hoặc thêm sau.</p>
 ${field(tr('Tên lớp'),input('nc-name','','VD: K65-KT1 hoặc CS101-A'))}
 ${field(tr('Dán danh sách sinh viên (tùy chọn — mỗi người 1 dòng)'),`<textarea id="nc-students" rows="6" placeholder="Nguyễn Văn An\nTrần Thị Bình\nhoặc: SV001, Lê Minh Châu\nhoặc dán trực tiếp từ Excel..."></textarea>`,'Chỉ nhập tên cũng được — hệ thống sẽ tự tạo mã sinh viên.')}
 <label class="checklabel"><input type="checkbox" id="nc-create-exam" checked>Tự động tạo sẵn đợt thi cho lớp này (rút tự do, không ép nhóm A/B).</label>
 ${field(tr('Tên đợt thi (nếu tạo tự động)'),input('nc-exam-name','','Để trống sẽ tự đặt theo tên lớp'))}`,
 [btn(tr('Tạo lớp ngay'),'save-class','','primary')]);
}
function newExamModal(){
 const existingClasses=classes();
 const defaultCls=existingClasses[0]||'';
 const singleTopic=TOPICS.length===1;
 modal(tr('Tạo đợt thi'),`
 ${field(tr('Tên đợt thi'),input('e-name',`${COURSE_META.label} — Vấn đáp`)) }
 ${field(tr('Lớp'),`<input id="e-class" list="e-class-list" value="${h(defaultCls)}" placeholder="Chọn lớp có sẵn hoặc gõ tên lớp mới..."><datalist id="e-class-list">${existingClasses.map(x=>`<option value="${h(x)}"></option>`).join('')}</datalist>`,'Có thể gõ trực tiếp tên lớp mới nếu chưa có.')}
 <div class="v12-exam-scope-head"><h3>Phạm vi bài học</h3><div class="btnrow">${btn(tr('Chọn tất cả'),'exam-check-all','','small')}${btn(tr('Bỏ chọn'),'exam-check-none','','small')}</div></div>
 <div class="checkboxgrid">${TOPICS.map((l,i)=>`<label class="checklabel"><input type="checkbox" name="e-lecture" value="${i+1}" checked>${TOPICS.length===1?h(l):`${i+1}. ${h(l)}`}</label>`).join('')}</div>
 <hr class="sectionrule">
 <div class="formgrid">
  ${field(tr('Cách rút cặp câu'),select('e-pair-mode',[['any','Tự do — 2 câu bất kỳ (Khuyến nghị)'],['auto','Tự động (A/B nếu đủ, không thì tự do)'],['ab','Cân bằng 1 câu A + 1 câu B (kiểu cũ)']],'any'))}
  ${field(tr('Giây / câu (30-900)'),input('e-time',120,'','number'))}
  ${field(tr('Mức độ'),select('e-difficulty',[['both','Tất cả mức độ (Cơ bản + Nâng cao)'],['standard','Chỉ cơ bản (Standard)']],'both'))}
 </div>
 <label class="checklabel"><input type="checkbox" id="e-same" ${singleTopic?'checked':''}>Cho phép hai câu cùng bài học${singleTopic?' (mặc định khi môn gộp chung)':''}.</label>
 <label class="checklabel"><input type="checkbox" id="e-integrated" checked>Bao gồm câu hỏi tích hợp / nhiều bài.</label>`,
 [btn(tr('Tạo đợt thi'),'save-exam','','primary')]);
}
function pickFile(accept,fn){const i=document.createElement('input');i.type='file';i.accept=accept;i.hidden=true;i.onchange=async()=>{i.remove();if(!i.files?.length)return;try{await fn(i.files[0]);}catch(e){toast(e.message,true);}};i.addEventListener('cancel',()=>i.remove());document.body.append(i);i.click();}
async function spreadsheetRows(file){return readXlsxRows(new Uint8Array(await file.arrayBuffer()));}
function importBank(){
 pickFile('.json,.csv,.xlsx',async file=>{
  const parsed=/\.xlsx$/i.test(file.name)?C.parseBankRows(await spreadsheetRows(file),file.name):C.parseBank(await file.text(),file.name);
  const collisions=parsed.questions.filter(q=>S.questions.some(x=>x.id===q.id));
  // Advisory only: everything in the file is loaded and usable. These notes tell the
  // instructor what to look at, they do not block the import.
  const problems=[
   ...parsed.errors,
   ...parsed.questions.flatMap((q,i)=>[
    ...C.validateQuestion(q,true),
    ...(COURSE_ID==='HSB3102E'?structuredQuestionIssues(q):[])
   ].map(x=>'Câu '+(i+1)+' ('+q.id+'): '+x))
  ];
  const withAnswer=parsed.questions.filter(q=>C.questionAnswers(q).length>0).length;
  const valid=parsed.questions.filter(q=>C.validateQuestion(q,false).length===0),invalid=parsed.questions.length-valid.length;
  const body=`<p><b>${parsed.questions.length}</b> câu (<b>${withAnswer}</b> câu có đáp án) · ${collisions.length} mã đã tồn tại · ${problems.length} góp ý</p>`+
   note(tr('Câu nhập vào dùng được ngay để rút đề, không cần duyệt lại. Đáp án là tùy chọn — có hay không đều nạp được và chỉ hiện trên màn hình giảng viên.'),'ok')+
   `<div class="importerrors">${problems.slice(0,30).map(h).join('<br>')}${problems.length>30?'<p>... và '+(problems.length-30)+' góp ý khác.</p>':''}</div>`+
   `<div class="tablewrap"><table class="import-preview-table"><caption>10 câu đầu trong file</caption><thead><tr><th>ID</th><th>Chủ đề</th><th>Nội dung câu hỏi</th><th>Đáp án (GV)</th></tr></thead><tbody>${parsed.questions.slice(0,10).map(q=>{const ans=C.questionAnswers(q);const ansText=ans.length?(ans[0].vi||ans[0].en):'';return `<tr><td>${h(q.id)}</td><td>${h(q.topic_vi||q.topic||'—')}</td><td>${h(q.prompt_vi||q.prompt_en||q.reference_mcq?.question||'')}</td><td>${ansText?h(ansText.length>72?ansText.slice(0,71)+'…':ansText):'<span class="muted">—</span>'}</td></tr>`;}).join('')}</tbody></table></div>`+
   `<div class="field"><label for="import-mode">Cách nạp</label><select id="import-mode"><option value="append">Thêm vào ngân hàng hiện có</option><option value="replace">Thay thế toàn bộ ngân hàng hiện có</option></select></div><div class="note error" id="import-replace-note" hidden>Xóa <b>${S.questions.length.toLocaleString('vi-VN')}</b> câu hỏi hiện có và lịch sử quay, rồi nạp <b>${valid.length.toLocaleString('vi-VN')}</b> câu hợp lệ từ file${invalid?` (${invalid} câu lỗi cấu trúc bị bỏ qua)`:''}. Điểm và lượt thi đã chốt được giữ nguyên. Ứng dụng tự tải một bản sao hoàn tác trước khi thay thế.</div>`+
   (collisions.length?'<label class="checklabel" id="import-overwrite-row"><input type="checkbox" id="import-overwrite"> Thay thế các câu trùng mã bằng phiên bản mới (giữ nguyên câu và điểm của lần thi trước). Nếu không chọn, bỏ qua mã đã có.</label>':'');
  modal(tr('Xem trước ngân hàng câu hỏi'),body,
   [btn(tr('Nhập ngân hàng'),'confirm-import-bank','','primary')]);
  dialog.importQuestions=parsed.questions;dialog.importFile=file.name;
  $('#import-mode')?.addEventListener('change',ev=>{
   const replace=ev.target.value==='replace',row=$('#import-overwrite-row');
   if(row)row.hidden=replace;$('#import-replace-note').hidden=!replace;
   const b=$('[data-act="confirm-import-bank"]');
   if(b){b.textContent=replace?`Thay thế ngân hàng bằng ${valid.length.toLocaleString('vi-VN')} câu`:'Nhập ngân hàng';b.disabled=replace&&!valid.length;}
  });
 });
}
function importStudents(){pickFile('.csv,.xlsx',async file=>{
 const xlsx=/\.xlsx$/i.test(file.name),text=xlsx?'':await file.text();
 const p=xlsx?C.parseStudentsRows(await spreadsheetRows(file)):C.parseStudents(text);
 const byId=new Map(S.students.map(x=>[x.student_id,x]));
 const additions=p.students.filter(x=>!byId.has(x.student_id));
 const same=p.students.filter(x=>{const old=byId.get(x.student_id);return old&&old.full_name===x.full_name&&old.class_name===x.class_name;});
 const changed=p.students.filter(x=>{const old=byId.get(x.student_id);return old&&(old.full_name!==x.full_name||old.class_name!==x.class_name);});
  // Replace mode: the file's classes replace their old roster.
  const fileClasses=[...new Set(p.students.map(s=>s.class_name))],fileIds=new Set(p.students.map(s=>s.student_id));
  const stale=S.students.filter(s=>fileClasses.includes(s.class_name)&&!fileIds.has(s.student_id));
  const staleKept=stale.filter(s=>S.attempts.some(a=>a.student_id===s.student_id)).length,staleRemoved=stale.length-staleKept;
 const rows=p.students.slice(0,12).map(s=>[s.student_id,s.full_name,s.class_name,byId.has(s.student_id)?(changed.some(x=>x.student_id===s.student_id)?'Khác dữ liệu cũ':'Đã có'):'Mới']);
 const source=p.format==='grades-lecturer'?'Grades (Lecturer) — xuất bảng điểm':'Danh sách sinh viên 3 cột';
 const mapping=Object.entries(p.columns).map(([to,from])=>`<code>${h(from)}</code> → <b>${h(to)}</b>`).join(' · ');
 const message=`<p><strong>${h(file.name)}</strong> · ${h(source)}</p>`+
  `<div class="v8-import-summary"><span><b>${p.students.length}</b> dòng hợp lệ cần kiểm tra</span><span><b>${additions.length}</b> sinh viên mới</span><span><b>${same.length}</b> đã có</span><span><b>${changed.length}</b> khác thông tin</span></div>`+
  `<p class="tiny muted">Ánh xạ: ${mapping}</p>`+
  `${note(tr('Chỉ lấy mã sinh viên, họ tên và lớp. Không nhập điểm học phần, ngày sinh, giới tính, trạng thái đủ điều kiện hoặc mã hành chính. Dữ liệu chỉ lưu trong trình duyệt này.'),'ok')}`+
  `<div class="field"><label for="import-mode">Cách nhập</label><select id="import-mode"><option value="append">Thêm vào danh sách hiện có</option><option value="replace">Thay thế danh sách cũ của các lớp trong file</option></select></div><div class="note error" id="import-replace-note" hidden>Sinh viên cũ của lớp ${fileClasses.map(c=>`<b>${h(c)}</b>`).join(', ')} không có trong file sẽ bị xóa: <b>${staleRemoved.toLocaleString('vi-VN')}</b> sinh viên${staleKept?`. <b>${staleKept.toLocaleString('vi-VN')}</b> sinh viên đã có lượt thi được giữ lại để bảo vệ điểm`:''}. Đợt thi được giữ nguyên. Ứng dụng tự tải một bản sao hoàn tác trước khi thay thế.</div>`+
  `${changed.length?`<label class="checklabel"><input type="checkbox" id="import-update-existing"> Cập nhật họ tên/lớp cho ${changed.length} mã đã tồn tại (giữ nguyên điểm và lịch sử lượt thi cũ).</label>`:''}`+
  `<div class="importerrors">${p.errors.map(x=>h(x)).join('<br>')}</div>`+
  `${tableHTML({headers:['Mã sinh viên','Họ tên','Lớp','Trạng thái'],rows},'Danh sách sinh viên đã nhập')}`+
  `<p class="tiny muted">Xem trước 12/${p.students.length} sinh viên. Dòng đã tồn tại và không thay đổi sẽ được bỏ qua an toàn.</p>`;
 modal(tr('Xem trước nhập danh sách sinh viên'),message,[btn(tr('Nhập danh sách'),'confirm-import-students','','primary',p.errors.length>0||(!additions.length&&!changed.length))]);
 dialog.importStudents=p.students;dialog.importFile=file.name;dialog.importFormat=p.format;
  $('#import-mode')?.addEventListener('change',ev=>{
   const replace=ev.target.value==='replace';$('#import-replace-note').hidden=!replace;
   const b=$('[data-act="confirm-import-students"]');
   // A pure replacement may only remove stale students, so it stays available
   // even when the file adds and changes nothing.
   if(b){b.textContent=replace?'Thay thế danh sách':'Nhập danh sách';b.disabled=p.errors.length>0||(replace?!additions.length&&!changed.length&&!staleRemoved:!additions.length&&!changed.length);}
  });
 });}
function backupDiffText(diff){
 const labels=[['questions','Câu hỏi'],['students','Sinh viên'],['exams','Đợt thi'],['attempts','Lượt thi'],['audit','Nhật ký']];
 return `<ul class="plainlist">${labels.map(([key,label])=>{const c=diff.summary.collections[key];return `<li>${label}: thêm ${c.added}, xóa ${c.removed}, sửa ${c.changed}, giữ nguyên ${c.unchanged}</li>`;}).join('')}</ul>`;
}
async function exportBackup(){
 const state=await read();
 const backup=await createBackup(state,{mode,courseId:COURSE_ID,appVersion:APP_VERSION,exportedAt:C.now()});
 download(`${COURSE_ID}_Backup_${mode}_${new Date().toISOString().replace(/[:.]/g,'-')}.json`,JSON.stringify(backup,null,2),'application/json');
 await write(s=>{s.settings.last_backup_export=C.now();C.event(s,'BACKUP_EXPORTED',{mode,format:backup.schema_version,checksum:backup.checksum});},'Đã tạo file backup v2 có mã kiểm tra. Hãy kiểm tra thư mục tải xuống.');
}
function restore(){pickFile('.json',async file=>{
 const raw=JSON.parse(await file.text());
 const verifiedState=await verifyBackup(raw,{mode,courseId:COURSE_ID});
 const summary=backupSummary(raw);
 const current=await read();
 const diff=diffBackup(current,verifiedState);
 const c=summary.counts;
 const checksumLine=summary.has_checksum
  ?`Mã kiểm tra: <code>${h(summary.checksum.slice(0,23))}…</code> (${h(summary.checksum_algorithm||'sha256')})`
  :'Bản sao phiên bản 1 không có mã kiểm tra; cấu trúc đã được xác thực và sẽ được nâng cấp khi xuất lại.';
 modal(tr('Khôi phục toàn bộ dữ liệu'),`${note(tr('Thao tác này thay thế không gian ')+h(mode)+' hiện tại. Tải backup hiện tại trước khi khôi phục. Hệ thống sẽ tự động tạo và tải bản sao hoàn tác v2 ngay trước khi áp dụng.','warn')}<p>Định dạng ${h(summary.format)} · ${c.questions} câu / ${c.students} sinh viên / ${c.exams} đợt / ${c.attempts} lượt thi / ${c.audit} nhật ký.</p><p class="tiny muted">${checksumLine}</p><p><b>Xem trước thay đổi:</b></p>${backupDiffText(diff)}${diff.summary.hasChanges?'':note(tr('Bản sao khớp với dữ liệu hiện tại.'),'ok')}${btn(tr('1. Tải backup hiện tại'),'pre-restore-backup')}<br><br>${field(tr('2. Gõ RESTORE để xác nhận'),input('restore-word'))}<label class="checklabel"><input type="checkbox" id="restore-confirm">Tôi đã lưu và kiểm tra file backup hiện tại.</label>`,[btn(tr('Khôi phục'),'confirm-restore','','danger')]);
 dialog.backup=raw;dialog.backedUp=false;
});}
async function flushFeedback(){clearTimeout(feedbackTimer);const a=currentAttempt(),el=$('#feedback');if(!a||!el||a.status==='COMPLETED')return;
 const x=C.activeAssignments(a).find(x=>x.slot===a.visible_slot);if(x&&x.feedback!==el.value){const v=el.value;const ok=await write(s=>C.saveGrade(s,a.id,x.id,x.scores,v,a.revision),'');if(!ok)throw new Error('Feedback not saved; operation stopped');}}
/* ---------- scoped delete and reset steps ----------
 * A record-deleting step first downloads a v2 rollback snapshot of the live workspace,
 * then applies `apply(checksum)` inside one transaction. Restoring the downloaded file
 * through "Khôi phục từ bản sao" brings the data back. */
async function rollbackThen(label,reason,apply){
 await flushFeedback();
 const current=await read();
 const rollback=await createRollbackSnapshot(current,{mode,courseId:COURSE_ID,appVersion:APP_VERSION,reason});
 download(`${COURSE_ID}_Rollback_${label}_${mode}_${new Date().toISOString().replace(/[:.]/g,'-')}.json`,JSON.stringify(rollback,null,2),'application/json');
 return apply(rollback.checksum);
}
let _rollDTO=null; // override DTO to broadcast rolling phases with student/slot context
const sharedProjectorChannel=typeof BroadcastChannel!=='undefined'?new BroadcastChannel(projectorChannelName(COURSE_ID,mode)):null;
const SHARED_PROJECTOR_STATE_KEY=projectorStateKey(COURSE_ID,mode);
function skipProjectorRoll(){rollBusy=false;_rollDTO=null;publish();render();}
function publish(overrideDTO){
 if(overrideDTO!==undefined)_rollDTO=overrideDTO;
 const dto=_rollDTO||(rollBusy?{type:'rolling'}:C.publicProjection(currentAttempt(),S?.settings.language));
 if(dto&&(dto.type==='question'||dto.type==='rolling'||dto.type==='waiting')){
   dto.projector_scope=`${COURSE_ID}::${mode}`;
  if(projectorChannel)projectorChannel.postMessage(dto);
  if(sharedProjectorChannel)sharedProjectorChannel.postMessage(dto);
  try{
   if(dto.type==='question')localStorage.setItem(SHARED_PROJECTOR_STATE_KEY,JSON.stringify(dto));
   else if(dto.type==='waiting')localStorage.removeItem(SHARED_PROJECTOR_STATE_KEY);
  }catch{}
 }
}
/* A token is minted on first load, not only when the projector button is pressed. The
 * channel therefore exists from boot, so the 1s heartbeat below keeps the projection
 * screen alive and its timer correct even before the instructor opens the window. */
function ensureProjectorToken(){
 if(!projectorToken){projectorToken=C.uid('screen');try{sessionStorage.setItem(`hsb-projector-${COURSE_ID}-${mode}`,projectorToken);}catch{}}
 return projectorToken;
}
function connectProjector(){if(!ensureProjectorToken())return;projectorChannel?.close();projectorChannel=new BroadcastChannel(projectorToken);projectorChannel.onmessage=e=>{if(e.data?.type==='ready')publish();};if(sharedProjectorChannel)sharedProjectorChannel.onmessage=e=>{if(e.data?.type==='ready')publish();};}
connectProjector();
/** The direct link to the projection screen for the current token. Opening this in a
 *  normal tab always works, even where the browser refuses window.open. */
function projectorHref(){return buildProjectorHref({courseId:COURSE_ID,mode,token:projectorToken||''});}
function projector(){
 ensureProjectorToken();
 /* Open the window SYNCHRONOUSLY, inside the click gesture.
  *
  * This used to run after `await` calls in the async click handler, which loses the
  * user-activation flag: Chrome then returns null from window.open and the instructor
  * only ever saw the "popup blocked" dialog. Nothing may be awaited before this call. */
 if(!projectorWindow||projectorWindow.closed){
  try{projectorWindow=window.open(projectorHref(),'_blank','popup,width=1280,height=800');}catch{projectorWindow=null;}
 }
 if(!currentAttempt()?.assignments?.length&&currentExam()&&studentId){
  rollQuestions().catch(()=>{});
 }else{
  publish();
 }
 if(!projectorWindow||projectorWindow.closed){
  // Popup blocked, or the window closed itself. Do not leave the instructor stuck:
  // explain it and provide a link they can open (or copy to the projector machine).
  projectorWindow=null;
  modal(tr('Mở màn hình trình chiếu'),note(tr('Trình duyệt đã chặn cửa sổ bật lên. Bấm nút bên dưới để mở màn hình trình chiếu trong một tab mới, hoặc sao chép liên kết này và mở trên máy chiếu.'),'warn')
   +`<p class="tiny">Liên kết trình chiếu:</p><p><a class="proj-link" href="${h(projectorHref())}" target="_blank" rel="noopener">${h(new URL(projectorHref(),location.href).href)}</a></p>`
   +note(tr('Giữ tab này mở trong suốt buổi thi. Màn hình trình chiếu tự kết nối lại khi trang này tải lại.')),
   [btn(tr('Mở trong tab mới'),'projector-open','','primary')]);
  return;
 }
 projectorWindow.focus();publish();toast(tr('Đã mở màn hình trình chiếu.'));
}
setInterval(()=>{if(S)publish();},1000);
function tick(){const a=S&&currentAttempt();if(!a)return;const x=C.activeAssignments(a).find(x=>x.slot===a.visible_slot),el=$('#timer-value');if(x&&el){const n=C.timerSeconds(x.timer);el.textContent=`${String(Math.floor(n/60)).padStart(2,'0')}:${String(n%60).padStart(2,'0')}`;el.classList.toggle('is-warning',n>0&&n<=30);el.classList.toggle('expired',n===0);}}
setInterval(tick,500);
async function action(act,el){
 if(SCOPED_DELETE_ACTS.has(act))return scopedDeleteAction(act,el);
 if(act==='dismiss-error'){el.closest('.error-toast').classList.remove('is-open');return;}
 if(act==='apply-update'){applyServiceWorkerUpdate();return;}
 if(act==='dismiss-update'){dismissServiceWorkerUpdate();return;}
 if(act==='close'){dialog.close();return;}
 if(act==='theme'){toggleTheme();return;}
 if(act==='lang'){setLang(nextLang());render();return;}
 if(act==='sort-students'){const col=el.dataset.col||'id';studentSort={col,dir:studentSort.col===col&&studentSort.dir==='ascending'?'descending':'ascending'};studentPage=0;render();return;}
 if(act==='sort-grades'){const col=el.dataset.col||'student';gradeSort={col,dir:gradeSort.col===col&&gradeSort.dir==='ascending'?'descending':'ascending'};render();return;}
 if(act==='new-course'){modal(tr('Thêm học phần / môn mới'),`<p class="muted">Chỉ cần nhập tên môn. Mã môn tự động tạo, và bạn có thể để trống danh sách bài nếu muốn gộp chung tất cả câu hỏi.</p>
 ${field(tr('Tên môn học'),input('new-course-title','','VD: Kinh tế vi mô, Cơ sở dữ liệu...'))}
 ${field(tr('Mã môn (tùy chọn — để trống sẽ tự tạo)'),input('new-course-id','','VD: HSB4201'))}
 <div class="field"><label>Cách chia câu hỏi</label><div class="v12-topic-presets">${btn(tr('Gộp chung cả môn'),'course-preset','data-preset="all"','small')}${btn(tr('8 bài (01–08)'),'course-preset','data-preset="8"','small')}${btn(tr('12 buổi (01–12)'),'course-preset','data-preset="12"','small')}</div></div>
 ${field(tr('Danh sách bài / chủ đề (tùy chọn · 1–24 dòng, hoặc gõ số như 10)'),`<textarea id="new-course-topics" rows="5" placeholder="Để trống nếu không cần chia bài\nHoặc nhập mỗi bài 1 dòng:\nChương 1: Giới thiệu\nChương 2: Phân tích"></textarea>`)}`,[btn(tr('Tạo học phần'),'save-course','','primary')]);return;}
 if(act==='course-preset'){
  const p=el.dataset.preset,ta=$('#new-course-topics');
  if(ta){ta.value=p==='all'?'Tất cả câu hỏi':Array.from({length:Number(p)||8},(_,i)=>`Bài ${String(i+1).padStart(2,'0')}`).join('\n');ta.focus();}
  return;
 }
 if(act==='save-course'){const c=addCourse({id:$('#new-course-id').value,title:$('#new-course-title').value,topics:$('#new-course-topics').value});dialog.close();switchCourse(c.id);return;}
 if(act==='set-bank-group'){filter.groupBy=el.dataset.group||'lecture';setBankGroupBy(filter.groupBy);if(filter.groupBy!=='group')filter.group='';filter.page=0;render();return;}
 if(act==='filter-bank-lecture'){filter.lecture=el.dataset.lecture||'';filter.page=0;render();return;}
 if(act==='new-class'){newClassModal();return;}
 if(act==='save-class'){
  const className=($('#nc-name')?.value||'').trim();
  C.assert(className.length>=1,'Vui lòng nhập tên lớp.');
  const rawStudents=($('#nc-students')?.value||'').trim();
  const parsed=rawStudents?C.parseBulkStudents(rawStudents,className):[];
  const createExam=$('#nc-create-exam')?.checked??true;
  const customExamName=($('#nc-exam-name')?.value||'').trim();
  let newExamId='';
  const ok=await write(s=>{
   if(parsed.length){
    const existingIds=new Set(s.students.map(x=>x.student_id));
    for(const st of parsed){
     let id=st.student_id,n=1;
     while(existingIds.has(id)){id=`${st.student_id}-${n}`;n++;}
     existingIds.add(id);
     s.students.push({student_id:id,full_name:st.full_name,class_name:st.class_name||className});
    }
    C.event(s,'STUDENTS_IMPORTED',{added:parsed.length,updated:0,skipped:0,format:'bulk-paste',filename:className});
   }
   if(createExam&&!s.exams.some(x=>x.class_name===className)){
    const ex={
     id:C.uid('exam'),
     name:customExamName||`${className} — Vấn đáp`,
     class_name:className,
     lectures:TOPICS.map((_,i)=>i+1),
     difficulty:['standard','stretch'],
     time_limit_seconds:120,
     allow_same_lecture:true,
     allow_reuse:false,
     integrated:true,
     pair_mode:'any',
     created_at:C.now()
    };
    s.exams.push(ex);
    newExamId=ex.id;
    C.event(s,'EXAM_CREATED',{id:ex.id,scope:ex.lectures,pair_mode:'any'});
   }else{
    newExamId=s.exams.find(x=>x.class_name===className)?.id||'';
   }
  },`Đã tạo lớp ${className}${parsed.length?` (${parsed.length} sinh viên)`:''}.`);
  if(ok){
   if(newExamId){examId=newExamId;studentId='';attemptId='';remember();}
   dialog.close();
   render();
  }
  return;
 }
 if(act==='exam-check-all'){document.querySelectorAll('[name=e-lecture]').forEach(x=>x.checked=true);return;}
 if(act==='exam-check-none'){document.querySelectorAll('[name=e-lecture]').forEach(x=>x.checked=false);return;}
 if(act==='speak-question'){const engine=await speakVisibleQuestion();C.assert(engine!=='none','Chưa có câu hỏi được hiển thị.');return;}
 if(act==='stop-speech'){stopSpeech();return;}
 if(act==='nav'){await flushFeedback();document.body.classList.remove('menu-open');if(dialog.open)dialog.close();navigate(el.dataset.view);return;}
 if(act==='goto-roulette'){await flushFeedback();location.assign(courseUrl(COURSE_ID,{demo:mode==='demo',page:'roulette.html'}));return;}
 if(act==='goto-roulette-demo'){await flushFeedback();location.assign(courseUrl(COURSE_ID,{demo:true,page:'roulette.html'}));return;}
 if(act==='toggle-menu'){setMobileMenu(!document.body.classList.contains('menu-open'));return;}
 if(act==='clear-bank-filters'){filter.search='';filter.lecture='';filter.group='';filter.status='';filter.page=0;render();$('#bank-search')?.focus();return;}
 if(act==='clear-student-search'){studentsSearch='';studentsClass='';studentsStatus='';studentPage=0;render();$('#students-search')?.focus();return;}
 if(act==='clear-grade-filters'){gradeSearch='';gradeExam='';render();$('#grade-search')?.focus();return;}
 if(act==='quick-add-question'){
  const text=($('#quick-q-text')?.value||'').trim();
  if(!text){$('#quick-q-text')?.focus();return;}
  const lec=Number($('#quick-q-lecture')?.value||1);
  const q=C.quickQuestionFromText(text,{lecture:lec,topic:'',time:120,examiner:S.settings.examiner||'Giảng viên'});
  if(await write(s=>{s.questions.push(q);C.event(s,'QUESTION_APPROVED',{id:q.id,version:1,quick:true});},'Đã thêm câu hỏi và sẵn sàng rút đề.')){
   filter.page=0;render();$('#quick-q-text')?.focus();
  }
  return;
 }
 if(act==='duplicate-question'){
  const src=S.questions.find(x=>x.id===el.dataset.id);C.assert(src,'Không tìm thấy câu hỏi.');
  const copy={...C.clone(src),id:C.uid('Q'),family_id:C.uid('F'),version:1,review_status:'APPROVED',created_at:C.now(),updated_at:C.now()};
  if(await write(s=>{s.questions.push(copy);C.event(s,'QUESTION_APPROVED',{id:copy.id,version:1,duplicated_from:src.id});},'Đã nhân bản câu hỏi.')){
   dialog.close();questionModal(copy.id);
  }
  return;
 }
 if(act==='edit-student'){
  const st=S.students.find(x=>x.student_id===el.dataset.id);C.assert(st,'Không tìm thấy sinh viên.');
  const hasAttempts=S.attempts.some(a=>a.student_id===st.student_id);
  modal(tr('Sửa thông tin sinh viên'),`<p class="tiny muted">Mã sinh viên: <b>${h(st.student_id)}</b></p>${field(V.name,input('es-name',st.full_name))}${field(V.class,`<input id="es-class" list="es-class-list" value="${h(st.class_name)}"><datalist id="es-class-list">${classes().map(x=>`<option value="${h(x)}"></option>`).join('')}</datalist>`)}`,[btn(V.save,'save-edit-student',`data-id="${h(st.student_id)}"`,'primary'),...(hasAttempts?[]:[btn(tr('Xóa sinh viên'),'delete-student',`data-id="${h(st.student_id)}"`,'danger')])]);
  return;
 }
 if(act==='save-edit-student'){
  const id=el.dataset.id,name=($('#es-name')?.value||'').trim(),cls=($('#es-class')?.value||'').trim();
  C.assert(name&&cls,'Vui lòng nhập đầy đủ họ tên và lớp.');
  if(await write(s=>{const st=s.students.find(x=>x.student_id===id);C.assert(st,'Không tìm thấy sinh viên.');st.full_name=name;st.class_name=cls;C.event(s,'STUDENT_UPDATED',{id,class_name:cls});},'Đã cập nhật sinh viên.'))dialog.close();
  return;
 }
 if(act==='delete-student'){
  const id=el.dataset.id;
  if(await write(s=>{C.assert(!s.attempts.some(a=>a.student_id===id),'Sinh viên đã có lượt thi, không thể xóa.');s.students=s.students.filter(x=>x.student_id!==id);C.event(s,'STUDENT_DELETED',{id});},'Đã xóa sinh viên.')){if(studentId===id){studentId='';attemptId='';remember();}dialog.close();}
  return;
 }
 if(act==='print-grades'){window.print();return;}
 if(act==='commands'){if(!dialog.open)openCommands();return;}
 if(act==='about'||act==='features'||act==='guide'){
  const section=$('#cover-'+act);section?.focus({preventScroll:true});section?.scrollIntoView({block:'start'});return;
 }
 if(act==='help'){modal(tr('Hướng dẫn nhanh'),`<ol class="exam-guide">${GUIDE_STEPS.map(([title,detail])=>`<li><div><h3>${title}</h3><p>${detail}</p></div></li>`).join('')}</ol>`);return;}
 if(act==='dashboard-draw'){await flushFeedback();navigate('exam');if(currentExam()&&studentId&&!currentAttempt()?.assignments.length)await rollQuestions();return;}
 if(act==='dashboard-pick-student'){await flushFeedback();navigate('exam');$('#student-select')?.focus();return;}
 if(act==='preview-question'){questionModal(el.dataset.id);return;}
 if(act==='go-student'){const target=S.students.find(s=>s.student_id===el.dataset.id);C.assert(target,'Student missing');const selectedExam=S.exams.find(e=>e.class_name===target.class_name);C.assert(selectedExam,'No exam for this class');examId=selectedExam.id;studentId=target.student_id;attemptId='';examStudentTerm='';remember();navigate('exam');return;}

 if(act==='mode'){await flushFeedback();location.href=courseUrl(COURSE_ID,{demo:mode!=='demo'});return;}
 if(act==='students-prev'){studentPage=Math.max(0,studentPage-1);render();return;}
 if(act==='students-next'){studentPage++;render();return;}
 if(act==='bank-prev'){filter.page--;render();return;}if(act==='bank-next'){filter.page++;render();return;}
 if(act==='edit-question'){questionModal(el.dataset.id);return;}if(act==='new-question'){questionModal();return;}
 if(act==='apply-question-json'){
  const q=JSON.parse($('#q-json').value);C.assert(q.id===dialog.question.id,'Question ID cannot change in this editor');const errors=C.validateQuestion(q);C.assert(!errors.length,errors.join('; '));
  const originalVersion=dialog.originalVersion;dialog.close();const old=S.questions.find(x=>x.id===q.id);if(old){const copy=C.clone(old);Object.assign(old,q);questionModal(q.id);Object.assign(old,copy);}else{questionModal();}
  dialog.question=q;dialog.originalVersion=originalVersion;
  if($('#q-main-prompt'))$('#q-main-prompt').value=q.prompt_vi||q.prompt_en||'';
  if($('#q-topic'))$('#q-topic').value=q.topic_vi||q.topic||'';
  if($('#q-time'))$('#q-time').value=q.time_limit_seconds||120;
  document.querySelectorAll('[name=q-lec-pick]').forEach(el=>{el.checked=(q.lecture_ids||[1]).includes(Number(el.value));});
  $('#q-prompt').value=q.prompt_en;$('#q-vi').value=q.prompt_vi||'';$('#q-lectures').value=q.lecture_ids.join(',');$('#q-family').value=q.family_id;$('#q-group').value=C.normalizeQuestionGroup(q.question_group);$('#q-difficulty').value=q.difficulty_band;$('#q-context').value=q.context||'';$('#q-context-vi').value=q.context_vi||'';$('#q-instr').value=q.response_instructions||'';$('#q-instr-vi').value=q.response_instructions_vi||'';[0,1,2].forEach(i=>$(`#q-rubric-${i}`).value=q.rubric?.[i]?.expected||'');[0,1,2].forEach(i=>{const el=$(`#q-rubric-vi-${i}`);if(el)el.value=q.rubric?.[i]?.expected_vi||'';});$('#q-mistakes').value=(q.common_misconceptions||[]).join('\n');$('#q-sources').value=JSON.stringify(q.source_refs||[],null,2);
  for(const [key,id]of [['title_en','q-title-en'],['title_vi','q-title-vi'],['case_intro_en','q-case-en'],['case_intro_vi','q-case-vi'],['task_en','q-task-en'],['task_vi','q-task-vi']]){if($('#'+id))$('#'+id).value=q[key]||'';}
  if($('#q-tables'))$('#q-tables').value=JSON.stringify(q.tables||[],null,2);
  if($('#q-glossary'))$('#q-glossary').value=JSON.stringify(q.glossary||[],null,2);
  $('#q-json').value=JSON.stringify(q,null,2);return;
 }
 if(act==='save-question'){
  const q=collectQuestion(),status=el.dataset.status,originalVersion=dialog.originalVersion;
  q.review_status=status;
  // A loaded question is accepted as it is: no automatic validation and no quality check
  // stands between the instructor and a usable question. Only the structural fields the
  // draw itself needs (id, family, lectures, group, difficulty, rubric shape) are checked.
  const errors=C.validateQuestion(q,false);
  C.assert(!errors.length,errors.join('; '));
  if(await write(s=>{
    const idx=s.questions.findIndex(x=>x.id===q.id),old=s.questions[idx];
    C.assert(!old||old.version===originalVersion,'Câu hỏi vừa bị thay đổi ở tab khác. Tải lại trước khi lưu.');
    q.version=old?old.version+1:1;q.updated_at=C.now();
    const ready=status==='APPROVED'?{...q,approved_by:s.settings.examiner,approved_at:C.now()}:q;
    if(status!=='APPROVED')delete ready.assessment_review;
    if(idx>=0)s.questions[idx]=ready;else s.questions.push(ready);
    C.event(s,status==='APPROVED'?'QUESTION_APPROVED':'QUESTION_DRAFT_SAVED',{id:ready.id,version:ready.version});
  }))dialog.close();return;
 }
 if(act==='approve-selected'){
  // One click, nothing checked, nothing refused: the questions are already in the
  // workspace and already usable, so this only records that the instructor read them.
  const versions=Object.fromEntries(S.questions.filter(q=>selected.has(q.id)).map(q=>[q.id,q.version]));
  if(!Object.keys(versions).length){toast(tr('Chọn ít nhất một câu để đánh dấu.'),true);return;}
   const ok=await write(s=>{
    for(const [id,version]of Object.entries(versions)){
      const i=s.questions.findIndex(q=>q.id===id);const q=s.questions[i];
      C.assert(q&&q.version===version,'Câu hỏi đã thay đổi; thử lại.');
      s.questions[i]={...q,review_status:'APPROVED',version:q.version+1,updated_at:C.now(),
        approved_by:s.settings.examiner,approved_at:C.now()};
    }
    C.event(s,'QUESTIONS_APPROVED',{ids:Object.keys(versions)});
   });
   if(!ok)return;
  selected.clear();render();toast(`Đã đánh dấu ${Object.keys(versions).length} câu là đã đọc.`);
  return;
 }
 if(act==='duplicates'){const r=C.duplicateReport(S.questions);modal('Ki\u1ec3m tra tr\u00f9ng l\u1eb7p',`<p>${r.exact.length} c\u1eb7p tr\u00f9ng ch\u00ednh x\u00e1c / ${r.near.length} c\u1eb7p g\u1ea7n gi\u1ed1ng c\u1ea7n \u0111\u1ecdc l\u1ea1i.</p><p class="tiny muted">So s\u00e1nh t\u1eeb v\u1ef1ng, kh\u00f4ng ph\u1ea3i \u0111\u00e1nh gi\u00e1 ng\u1eef ngh\u0129a b\u1eb1ng AI. Kh\u00f4ng c\u00f3 c\u1ea3nh b\u00e1o kh\u00f4ng c\u00f3 ngh\u0129a l\u00e0 kh\u00f4ng tr\u00f9ng \u00fd.</p><pre class="sql">${h(JSON.stringify(r,null,2))}</pre>`);return;}
 if(act==='download-vietnamese-json'||act==='download-vietnamese-csv'){
  C.assert(COURSE_ID==='HSB3102E','File mẫu này dành cho môn HSB3102E.');
  const csv=act==='download-vietnamese-csv';
  const name=csv?'HSB3102E_ExamBank_500_Import.csv':'HSB3102E_ExamBank_500_Import.json';
  const r=await fetch('./data/'+name,{cache:'no-cache'});
  C.assert(r.ok,'Không thể tải bộ đề '+name);
  download(name,await r.text(),csv?'text/csv;charset=utf-8':'application/json');
  return;
 }
 if(act==='export-legacy-audit'){
  const r=await fetch('./data/legacy-audit.csv',{cache:'no-cache'});C.assert(r.ok,'Báo cáo kiểm toán 500 câu cũ chưa được phát hành.');download('HSB3102E_Legacy_500_Context_Audit.csv',await r.text(),'text/csv;charset=utf-8');return;
 }
 if(act==='export-bank'){download(`${COURSE_ID}_QuestionBank.json`,JSON.stringify({schema_version:1,questions:S.questions},null,2),'application/json');return;}
 if(act==='export-bank-csv'){download(`${COURSE_ID}_QuestionBank.csv`,C.toCSV([C.QUESTION_HEADERS,...S.questions.map(C.questionToRow)]));return;}
 if(act==='question-template'){modal(tr('Mẫu nhập câu hỏi'),`<p>Mẫu gồm đúng các cột hệ thống đọc khi nhập ngân hàng, kèm hai câu ví dụ để đối chiếu.</p><ul class="plainlist"><li><b>id</b> và <b>family_id</b>: để trống thì hệ thống tự sinh.</li><li><b>lecture_ids</b>: số bài, nhiều bài cách nhau bằng dấu chấm phẩy — ví dụ <code>4;5</code> (để trống sẽ gán Bài 1).</li><li><b>question_group</b>: tùy chọn (<code>ALL</code>, <code>A</code> hoặc <code>B</code>); để trống nếu không cần chia A/B.</li><li><b>rubric_json</b>: tùy chọn; nếu có thì dùng 3 tiêu chí điểm tối đa 2 / 2 / 1.</li></ul>${note(tr('Câu nhập vào dùng được ngay để rút đề, không cần duyệt lại.'),'ok')}`,[btn(tr('Tải mẫu Excel (.xlsx)'),'question-template-xlsx','','primary'),btn(tr('Tải mẫu CSV'),'question-template-csv')]);return;}
 if(act==='question-template-csv'){download(`${COURSE_ID}_QuestionTemplate.csv`,C.toCSV(C.questionTemplateRows()));toast(tr('Đã tải mẫu CSV. Điền thêm dòng rồi chọn “Nhập ngân hàng”.'));return;}
 if(act==='question-template-xlsx'){download(`${COURSE_ID}_QuestionTemplate.xlsx`,xlsxBytes(C.questionTemplateRows()),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');toast(tr('Đã tải mẫu Excel. Điền thêm dòng rồi chọn “Nhập ngân hàng”.'));return;}
 if(act==='import-bank'){importBank();return;}
 if(act==='confirm-import-bank'){
  const qs=dialog.importQuestions,overwrite=$('#import-overwrite')?.checked??false,filename=dialog.importFile;
  if($('#import-mode')?.value==='replace'){
   // Replace mode loads only structurally valid questions, and never touches the
   // current bank when the file has none.
   const ready=qs.filter(q=>C.validateQuestion(q,false).length===0);
   C.assert(ready.length,'File không có câu hỏi hợp lệ, ngân hàng hiện tại được giữ nguyên.');
   if(busy)return;
   // One transaction: the current bank is cleared and the file questions are inserted
   // together, after a rollback snapshot has been downloaded.
   const ok=await rollbackThen('BeforeBankReplace','trước khi thay thế ngân hàng câu hỏi',checksum=>write(s=>{
    C.clearQuestions(s,{rollbackChecksum:checksum});
    for(const raw of ready)s.questions.push({...raw,version:Number(raw.version)||1,updated_at:C.now(),review_status:'APPROVED',approved_by:s.settings.examiner,approved_at:C.now()});
    C.event(s,'BANK_IMPORTED',{filename,created:ready.length,replaced:0,skipped:qs.length-ready.length,replaced_bank:true});
    selected.clear();filter.page=0;
   },`Đã thay thế ngân hàng bằng ${ready.length.toLocaleString('vi-VN')} câu hỏi từ file${qs.length>ready.length?` (${(qs.length-ready.length).toLocaleString('vi-VN')} câu lỗi cấu trúc bị bỏ qua)`:''}. Bản sao hoàn tác đã được tải về.`));
   if(ok)dialog.close();
   return;
  }
  // A loaded question is accepted as it is. The import preview still reports what the
  // advisory checks found, but nothing here refuses a question the instructor loaded.
  if(await write(s=>{
    let created=0,replaced=0,skipped=0;
    for(const raw of qs){
      const idx=s.questions.findIndex(q=>q.id===raw.id),old=s.questions[idx];
      if(idx>=0&&!overwrite){skipped++;continue;}
      const ready={...raw,version:old?old.version+1:1,updated_at:C.now(),review_status:'APPROVED',
        approved_by:s.settings.examiner,approved_at:C.now()};
      if(idx>=0){s.questions[idx]=ready;replaced++;}
      else{s.questions.push(ready);created++;}
    }
    C.event(s,'BANK_IMPORTED',{filename,created,replaced,skipped});
  },'Đã nhập ngân hàng câu hỏi. Câu đã nạp là rút được ngay.'))dialog.close();
  return;
 }
 if(act==='student-template'){download('Students_Template.csv',C.toCSV([['student_id','full_name','class_name'],['SV001','Nguy\u1ec5n V\u0103n An','LOP-1'],['SV002','Tr\u1ea7n Th\u1ecb B\u00ecnh','LOP-1']]));return;}
 if(act==='new-student'){modal('Th\u00eam sinh vi\u00ean',field(V.id,input('s-id','','VD: SV001'))+field(V.name,input('s-name','','VD: Nguyễn Văn An'))+field(V.class,input('s-class',classes()[0]||'LOP-1')),[btn('Th\u00eam sinh vi\u00ean','save-student','','primary')]);return;}
 if(act==='save-student'){
  const fields=['s-id','s-name','s-class'].map(id=>$('#'+id)),missing=fields.find(f=>!f.value.trim());fields.forEach(f=>f.removeAttribute('aria-invalid'));if(missing){missing.setAttribute('aria-invalid','true');missing.setAttribute('aria-describedby','dialog-error-message');toast(tr('Nhập đầy đủ mã sinh viên, họ tên và lớp rồi chọn thêm sinh viên.'),true);missing.focus();return;}
  const student={student_id:$('#s-id').value.trim(),full_name:$('#s-name').value.trim(),class_name:$('#s-class').value.trim()};
  if(await write(s=>{C.assert(!s.students.some(x=>x.student_id===student.student_id),'Mã sinh viên đã có trong danh sách. Nhập mã khác hoặc kiểm tra danh sách hiện tại.');s.students.push(student);C.event(s,'STUDENT_ADDED',{id:student.student_id});}))dialog.close();return;
 }
 if(act==='import-students'){importStudents();return;}
 if(act==='template-download-students-csv'){download(`${COURSE_ID}_Students_Template.csv`,C.toCSV(templatesSampleStudents()));toast(tr('Đã tải mẫu danh sách sinh viên. Điền thêm dòng rồi chọn “Nhập danh sách sinh viên”.'));return;}
 if(act==='template-download-bank-csv'){download(`${COURSE_ID}_QuestionBank_Template.csv`,C.toCSV(C.questionTemplateRows()));toast(tr('Đã tải mẫu CSV ngân hàng câu hỏi. Điền thêm dòng rồi chọn “Nhập ngân hàng câu hỏi”.'));return;}
 if(act==='template-download-bank-xlsx'){download(`${COURSE_ID}_QuestionBank_Template.xlsx`,xlsxBytes(C.questionTemplateRows()),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');toast(tr('Đã tải mẫu Excel ngân hàng câu hỏi. Điền thêm dòng rồi chọn “Nhập ngân hàng câu hỏi”.'));return;}
 if(act==='template-download-bank-json'){download(`${COURSE_ID}_QuestionBank_Template.json`,JSON.stringify({schema_version:C.SCHEMA_VERSION,questions:templatesSampleQuestions()},null,2),'application/json');toast(tr('Đã tải mẫu JSON ngân hàng câu hỏi. Điền thêm câu rồi chọn “Nhập ngân hàng câu hỏi”.'));return;}
 if(act==='confirm-import-students'){
  const students=dialog.importStudents,updateExisting=$('#import-update-existing')?.checked??false;
  C.assert(Array.isArray(students)&&students.length,'Không có dữ liệu sinh viên hợp lệ.');
  if($('#import-mode')?.value==='replace'){
   if(busy)return;
   // One transaction adds, updates and removes together: a merge that throws leaves
   // the roster untouched. A rollback snapshot is downloaded first.
   let summary=null;
   const ok=await rollbackThen('BeforeRosterReplace','trước khi thay thế danh sách sinh viên',()=>write(s=>{summary=C.mergeStudents(s,students,{updateExisting,format:dialog.importFormat,filename:dialog.importFile,replaceClasses:[...new Set(students.map(s=>s.class_name))]});},''));
   if(ok){
    if(studentId&&!S.students.some(s=>s.student_id===studentId)){studentId='';attemptId='';}
    studentPage=0;remember();
    toast(`Đã thay thế danh sách: thêm ${summary.added}, cập nhật ${summary.updated}, xóa ${summary.removed} sinh viên cũ${summary.kept?`, giữ lại ${summary.kept} sinh viên đã có lượt thi`:''}. Bản sao hoàn tác đã được tải về.`);
    dialog.close();
   }
   return;
  }
  if(await write(s=>C.mergeStudents(s,students,{updateExisting,format:dialog.importFormat,filename:dialog.importFile}),
   'Đã nhập danh sách sinh viên. Điểm và lịch sử thi cũ không bị thay đổi.'))dialog.close();return;
 }
 if(act==='new-exam'){newExamModal();return;}
 if(act==='save-exam'){
  const className=$('#e-class').value.trim();
  const lectures=[...document.querySelectorAll('[name=e-lecture]:checked')].map(x=>Number(x.value));
  const e={id:C.uid('exam'),name:$('#e-name').value.trim(),class_name:className,lectures,difficulty:$('#e-difficulty').value==='both'?['standard','stretch']:['standard'],time_limit_seconds:Number($('#e-time').value),allow_same_lecture:$('#e-same').checked||lectures.length===1,allow_reuse:false,integrated:$('#e-integrated').checked,pair_mode:$('#e-pair-mode')?.value||'any',created_at:C.now()};C.validateExam(e);
  if(await write(s=>{s.exams.push(e);C.event(s,'EXAM_CREATED',{id:e.id,scope:e.lectures,pair_mode:e.pair_mode});})){examId=e.id;studentId='';attemptId='';remember();dialog.close();navigate('exam');}return;
 }
 if(act==='capacity'){
  const e=currentExam();C.assert(e,'Select an exam');const c=C.capacity(C.qualityBank(S),e,S.attempts),students=S.students.filter(s=>s.class_name===e.class_name),waiting=students.filter(s=>!S.attempts.some(a=>a.exam_id===e.id&&a.student_id===s.student_id&&a.assignments.length)).length;
  const metrics=c.mode==='any'
   ?`<div class="metric"><div class="number">${c.approved}</div><div class="label">Câu dùng được</div></div><div class="metric"><div class="number">${c.families}</div><div class="label">Nhóm/câu độc lập</div></div><div class="metric"><div class="number">${c.unusedFamilies}</div><div class="label">Câu chưa dùng</div></div><div class="metric"><div class="number">${c.guaranteedPairs}</div><div class="label">Cặp hợp lệ còn lại</div></div>`
   :`<div class="metric"><div class="number">${c.A}</div><div class="label">Câu A dùng được</div></div><div class="metric"><div class="number">${c.B}</div><div class="label">Câu B dùng được</div></div><div class="metric"><div class="number">${c.unusedFamilies}</div><div class="label">Họ câu chưa dùng</div></div><div class="metric"><div class="number">${c.guaranteedPairs}</div><div class="label">Cặp hợp lệ còn lại</div></div>`;
  modal(tr('Sức chứa ngân hàng'),`<div class="metrics">${metrics}</div>${note(`${waiting} sinh viên chưa rút đề. ${waiting>c.guaranteedPairs?'Cần bổ sung câu hỏi, mở rộng phạm vi hoặc bật cho phép lặp/cùng bài.':'Hiện tại đủ cặp câu cho toàn bộ danh sách chờ.'}`,waiting>c.guaranteedPairs?'warn':'ok')}<p class="tiny muted">Chế độ rút hiện tại: <b>${c.mode==='any'?'Tự do (không ép A/B)':'Cân bằng 1 câu A + 1 câu B'}</b>.</p>`);return;
 }
 if(act==='reuse-policy'){const e=currentExam();C.assert(e,'Select an exam');modal('Thay \u0111\u1ed5i ch\u00ednh s\u00e1ch l\u1eb7p',note('Thay \u0111\u1ed5i ch\u1ec9 \u00e1p d\u1ee5ng cho c\u1eb7p ch\u01b0a r\u00fat, kh\u00f4ng thay \u0111\u1ec1 \u0111\u00e3 kh\u00f3a.','warn')+`<label class="checklabel"><input type="checkbox" id="reuse-check" ${e.allow_reuse?'checked':''}>Cho ph\u00e9p l\u1eb7p c\u00f3 ki\u1ec3m so\u00e1t; \u01b0u ti\u00ean h\u1ecd c\u00e2u \u00edt d\u00f9ng.</label>`+field(V.reason,input('reuse-reason')),[btn('X\u00e1c nh\u1eadn','save-reuse','','primary')]);return;}
 if(act==='save-reuse'){const value=$('#reuse-check').checked,reason=$('#reuse-reason').value.trim();C.assert(reason,'A reason is required');if(await write(s=>{const e=s.exams.find(x=>x.id===examId);const before=e.allow_reuse;e.allow_reuse=value;C.event(s,'REUSE_POLICY_CHANGED',{exam_id:e.id,before,after:value,reason});}))dialog.close();return;}
 if(act==='draw'){await rollQuestions();return;}
 if(act==='score'){
  clearTimeout(feedbackTimer);const a=currentAttempt(),x=C.activeAssignments(a).find(x=>x.slot===a.visible_slot),scores=[...x.scores];scores[Number(el.dataset.index)]=el.dataset.score==='null'?null:Number(el.dataset.score);const feedback=$('#feedback')?.value??x.feedback;
  await write(s=>C.saveGrade(s,a.id,x.id,scores,feedback,a.revision),V.saved);return;
 }
 if(act==='score-question'){
  clearTimeout(feedbackTimer);const a=currentAttempt(),x=C.activeAssignments(a).find(x=>x.slot===a.visible_slot);
  const raw=el.dataset.total,scores=C.splitQuestionScore(raw==='null'?null:Number(raw),x.snapshot.rubric);
  const feedback=$('#feedback')?.value??x.feedback;
  await write(s=>C.saveGrade(s,a.id,x.id,scores,feedback,a.revision),V.saved);return;
 }
 if(act==='score-total10'){
  clearTimeout(feedbackTimer);const a=currentAttempt();
  const n=Number(el.dataset.total10);
  C.assert(Number.isFinite(n)&&n>=0&&n<=10,'Tổng điểm phải từ 0 đến 10');
  const q1Score=Math.min(5,Math.max(0,Math.round((n/2)*4)/4));
  const q2Score=Math.min(5,Math.max(0,Math.round((n-q1Score)*4)/4));
  const feedback=$('#feedback')?.value;
  await write(s=>{
   const att=s.attempts.find(item=>item.id===a.id);
   const [one,two]=C.activeAssignments(att);
   if(!two.exposed_at)C.revealSecond(s,att.id);
   const fb1=att.visible_slot===1&&feedback!==undefined?feedback:one.feedback;
   const fb2=att.visible_slot===2&&feedback!==undefined?feedback:two.feedback;
   C.saveGrade(s,att.id,one.id,C.splitQuestionScore(q1Score,one.snapshot.rubric),fb1,att.revision);
   C.saveGrade(s,att.id,two.id,C.splitQuestionScore(q2Score,two.snapshot.rubric),fb2,att.revision);
  },`Đã chấm tổng ${n}/10 (Câu 1: ${q1Score}/5 · Câu 2: ${q2Score}/5)`);
  return;
 }
 if(act==='reveal'){await revealSecondWithShow();return;}
 if(act==='slot'){await flushFeedback();const a=currentAttempt(),slot=Number(el.dataset.slot);await write(s=>{const x=s.attempts.find(x=>x.id===a.id);const target=C.activeAssignments(x).find(y=>y.slot===slot);C.assert(target,'Question not found');if(!target.exposed_at&&slot===2)C.revealSecond(s,x.id);x.visible_slot=slot;},'');return;}
 if(act==='timer'){await flushFeedback();const a=currentAttempt(),x=C.activeAssignments(a).find(x=>x.slot===a.visible_slot);await write(s=>C.timerAction(s,a.id,x.id,el.dataset.action),'');return;}
 if(act==='complete'){await flushFeedback();const a=currentAttempt();if(await write(s=>C.completeAttempt(s,a.id),'\u0110\u00e3 ho\u00e0n t\u1ea5t v\u00e0 l\u01b0u \u0111i\u1ec3m /10.')){if(S.attempts.filter(x=>x.status==='COMPLETED').length%5===0)toast('\u0110\u00e3 l\u01b0u. H\u00e3y xu\u1ea5t backup sau nh\u00f3m sinh vi\u00ean n\u00e0y.');await advanceToNextStudent();}return;}
 if(act==='projector'){projector();return;}
 if(act==='set-motion-mode'){setMotionMode(el.dataset.mode||'focused');render();return;}
 // Skip the projector roulette animation from the instructor side.
 if(act==='skip-roll'){skipProjectorRoll();if(projectorChannel)projectorChannel.postMessage({type:'skip'});if(sharedProjectorChannel)sharedProjectorChannel.postMessage({type:'skip'});return;}
 // Fallback when the browser blocks popups: open the projection screen as a normal tab.
 if(act==='projector-open'){dialog.close();window.open(projectorHref(),'_blank','noopener');publish();return;}
 if(act==='language'){await write(s=>{s.settings.language=s.settings.language==='en'?'vi':'en';},'');return;}
 if(act==='next-student'){
  await flushFeedback();const a=currentAttempt();C.assert(!a||['COMPLETED','ABSENT','PAUSED'].includes(a.status),'Complete or postpone this attempt before moving on.');
  const list=S.students.filter(s=>s.class_name===currentExam()?.class_name);const start=list.findIndex(s=>s.student_id===studentId);let next=null;
  for(let n=1;n<=list.length;n++){const s=list[(start+n)%list.length];if(!S.attempts.some(a=>a.exam_id===examId&&a.student_id===s.student_id&&a.status==='COMPLETED')){next=s;break;}}
  if(next){studentId=next.student_id;attemptId='';examStudentTerm='';remember();render();publish();}else toast('Danh s\u00e1ch \u0111\u00e3 ho\u00e0n t\u1ea5t. H\u00e3y xu\u1ea5t backup v\u00e0 b\u1ea3ng \u0111i\u1ec3m.');return;
 }
 if(act==='absent'){C.assert(studentId,'Chọn sinh viên trước.');const st=S.students.find(x=>x.student_id===studentId);modal(tr('Đánh dấu sinh viên vắng'),note(`Xác nhận đánh dấu <b>${h(st?.full_name||studentId)}</b> (${h(studentId)}) vắng mặt? Hệ thống không tự chấm 0 điểm.`,'warn'),[btn(tr('Xác nhận vắng'),'confirm-absent','','danger')]);return;}
 if(act==='confirm-absent'){if(await write(s=>{const a=C.createAttempt(s,examId,studentId);C.assert(!a.assignments.length,'Lượt thi đã rút đề không thể chuyển sang vắng.');a.status='ABSENT';a.revision++;C.event(s,'ABSENT',{attempt_id:a.id});attemptId=a.id;},'Đã đánh dấu sinh viên vắng.')){remember();dialog.close();}return;}
 if(act==='postpone'){await flushFeedback();const a=currentAttempt();await write(s=>{const x=s.attempts.find(x=>x.id===a.id);C.assert(!['COMPLETED','ABSENT'].includes(x.status),'Attempt locked');x.assignments.forEach(q=>q.timer={remaining:C.timerSeconds(q.timer),end_at:null});x.status='PAUSED';x.revision++;C.event(s,'ATTEMPT_POSTPONED',{attempt_id:x.id});});return;}
 if(act==='resume-attempt'){const a=currentAttempt();await write(s=>{const x=s.attempts.find(x=>x.id===a.id);C.assert(x.status==='PAUSED','Not postponed');x.status=C.activeAssignments(x).every(y=>y.exposed_at&&C.scoreTotal(y.scores,y.snapshot.rubric)!==null)?'READY':'IN_PROGRESS';x.revision++;C.event(s,'ATTEMPT_RESUMED',{attempt_id:x.id});});return;}
 if(act==='replace'){await flushFeedback();modal('\u0110\u1ed5i c\u00e2u h\u1ecfi c\u00f3 l\u00fd do',note('Ch\u1ec9 \u0111\u1ed5i khi c\u00e2u l\u1ed7i ho\u1eb7c sai ph\u1ea1m vi. C\u00e2u c\u0169 v\u00e0 \u0111i\u1ec3m c\u0169 v\u1eabn \u0111\u01b0\u1ee3c gi\u1eef trong nh\u1eadt k\u00fd; kh\u00f4ng tr\u1ea3 c\u00e2u \u0111\u00e3 l\u1ed9 v\u1ec1 kho ch\u01b0a d\u00f9ng.','warn')+field(V.reason,input('replace-reason')),[btn('X\u00e1c nh\u1eadn \u0111\u1ed5i','confirm-replace','','danger')]);return;}
 if(act==='confirm-replace'){const a=currentAttempt(),reason=$('#replace-reason').value.trim();if(await write(s=>C.replaceQuestion(s,a.id,a.visible_slot,reason)))dialog.close();return;}
 if(act==='retake'){modal('L\u01b0\u1ee3t thi l\u1ea1i / b\u1ed5 sung',field(V.reason,input('retake-reason'))+note('T\u1ea1o l\u01b0\u1ee3t ri\u00eang, kh\u00f4ng ghi \u0111\u00e8 l\u01b0\u1ee3t thi c\u0169. Gi\u1ea3ng vi\u00ean quy\u1ebft \u0111\u1ecbnh l\u01b0\u1ee3t n\u00e0o d\u00f9ng cho \u0111i\u1ec3m ch\u00ednh th\u1ee9c.'),[btn('T\u1ea1o l\u01b0\u1ee3t thi','confirm-retake','','primary')]);return;}
 if(act==='confirm-retake'){const reason=$('#retake-reason').value.trim();C.assert(reason,'A reason is required');if(await write(s=>{const a=C.createAttempt(s,examId,studentId,reason);attemptId=a.id;})){remember();dialog.close();render();}return;}
 if(act==='amend'){
  const a=currentAttempt(),x=C.activeAssignments(a).find(x=>x.slot===a.visible_slot),curTotal=C.scoreTotal(x.scores,x.snapshot.rubric)??0;
  modal('S\u1eeda \u0111i\u1ec3m \u0111\u00e3 ho\u00e0n t\u1ea5t',`<p>${h(x.snapshot.id)} \u00b7 C\u00e2u ${x.slot}</p>${field(tr('Điểm câu hỏi (/5 · bước điểm 0.25)'),`<input id="amend-total" type="number" min="0" max="5" step="0.25" value="${curTotal}">`)}${field(V.feedback,`<textarea id="amend-feedback">${h(x.feedback)}</textarea>`)}${field('L\u00fd do b\u1eaft bu\u1ed9c',input('amend-reason'))}`,[btn('L\u01b0u & ghi nh\u1eadt k\u00fd','confirm-amend','','primary')]);dialog.amend={attempt:a.id,assignment:x.id,rubric:x.snapshot.rubric,revision:a.revision};return;
 }
 if(act==='confirm-amend'){const p=dialog.amend,val=$('#amend-total').value;C.assert(val!=='','Vui lòng nhập điểm');const scores=C.splitQuestionScore(Number(val),p.rubric),feedback=$('#amend-feedback').value,reason=$('#amend-reason').value.trim();if(await write(s=>C.saveGrade(s,p.attempt,p.assignment,scores,feedback,p.revision,reason)))dialog.close();return;}
 if(act==='open-attempt'){const a=S.attempts.find(a=>a.id===el.dataset.id);C.assert(a,'Attempt not found');examId=a.exam_id;studentId=a.student_id;attemptId=a.id;remember();navigate('exam');publish();return;}
 if(act==='export-grades'){download(`${COURSE_ID}_Grades.csv`,C.toCSV(C.gradeRows(S,gradeExam)));return;}
 if(act==='export-xlsx'){download(`${COURSE_ID}_Grades.xlsx`,xlsxBytes(C.gradeRows(S,gradeExam)),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');return;}
 if(act==='export-details'){download(`${COURSE_ID}_AttemptDetails_PRIVATE.json`,JSON.stringify(S.attempts.filter(a=>!gradeExam||a.exam_id===gradeExam),null,2),'application/json');return;}
 if(act==='export-backup'){await flushFeedback();await exportBackup();return;}
 if(act==='restore'){restore();return;}
 if(act==='pre-restore-backup'){await exportBackup();dialog.backedUp=true;return;}
 if(act==='confirm-restore'){
  C.assert(dialog.backedUp&&$('#restore-confirm').checked&&$('#restore-word').value==='RESTORE','Download/verify the current backup and type RESTORE first.');
  await flushFeedback();
  const b=dialog.backup;
  const verified=await verifyBackup(b,{mode,courseId:COURSE_ID});
  const current=await read();
  const rollback=await createRollbackSnapshot(current,{mode,courseId:COURSE_ID,appVersion:APP_VERSION,reason:'trước khi khôi phục bản sao'});
  download(`${COURSE_ID}_Rollback_BeforeRestore_${mode}_${new Date().toISOString().replace(/[:.]/g,'-')}.json`,JSON.stringify(rollback,null,2),'application/json');
  if(await write(s=>{const next=C.clone(verified);next.settings.course_id=COURSE_ID;C.event(next,'BACKUP_RESTORED',{exported_at:b.exported_at||null,format:b.schema_version,checksum:b.checksum||null,rollback_checksum:rollback.checksum,previous_revision:s.revision});return {replacementState:next};})){
   examId=S.exams[0]?.id||'';studentId='';attemptId='';remember();dialog.close();render();
  }else C.assert(false,'Khôi phục chưa được áp dụng. Hãy thử lại.');
  return;
 }
 if(act==='save-settings'){const name=$('#examiner').value.trim(),lang=$('#settings-language').value;C.assert(name,'Examiner name required');await write(s=>{s.settings.examiner=name;s.settings.language=lang;C.event(s,'SETTINGS_UPDATED',{language:lang});});return;}
 if(act==='storage-health'){
  const health=await storageHealth();
  const pct=health.usage!==null&&health.quota?Math.round(100*health.usage/health.quota):null;
  const fmt=n=>typeof n==='number'?`${(n/1048576).toFixed(1)} MB`:'không rõ';
  const lines=[
   `<p>Ước lượng dung lượng: <b>${health.has_estimate?'có hỗ trợ':'không hỗ trợ'}</b> · Lưu trữ bền vững: <b>${health.persisted===true?'đã cấp':health.persisted===false?'chưa cấp':'không rõ'}</b></p>`,
   `<p>Đã dùng: <b>${fmt(health.usage)}</b> / <b>${fmt(health.quota)}</b>${pct!==null?` (${pct}%)`:''}</p>`,
   health.errors.length?note(`Lỗi đọc thông tin lưu trữ: ${h(health.errors.join('; '))}`,'warn'):''
  ].join('');
  modal(tr('Tình trạng lưu trữ trình duyệt'),`${lines}${note(tr('Đây là chẩn đoán cục bộ, không gửi dữ liệu đi đâu. Dù còn dung lượng, hãy luôn xuất bản sao lưu trước buổi thi.'),'ok')}`,[btn(V.close,'close')]);
  return;
 }
 if(act==='persist'){const granted=await navigator.storage?.persist?.();toast(granted?'Tr\u00ecnh duy\u1ec7t \u0111\u00e3 c\u1ea5p l\u01b0u tr\u1eef b\u1ec1n v\u1eefng. V\u1eabn c\u1ea7n backup.':'Tr\u00ecnh duy\u1ec7t ch\u01b0a c\u1ea5p l\u01b0u tr\u1eef b\u1ec1n v\u1eefng. H\u00e3y xu\u1ea5t backup th\u01b0\u1eddng xuy\u00ean.');return;}
 if(act==='export-audit'){download(`${COURSE_ID}_Audit_PRIVATE.json`,JSON.stringify(S.audit,null,2),'application/json');return;}
 if(act==='reset-workspace'){
  modal(`Làm trống học phần «${h(COURSE_META.label)}»`,note(`Thao tác này sẽ xóa toàn bộ câu hỏi, lớp, đợt thi, lượt thi, điểm và nhật ký của học phần (${mode==='demo'?'Chế độ dùng thử':'Dữ liệu thật'}). Trước khi xóa, ứng dụng tự tải một bản sao hoàn tác (file JSON). Hãy lưu file đó nếu cần khôi phục.${mode==='demo'?' Dữ liệu mẫu sẽ được nạp lại ở lần mở tiếp theo.':COURSE_ID==='HSB3102E'?' Dữ liệu gốc đi kèm học phần (bộ câu hỏi gốc, danh sách lớp gốc) sẽ được nạp lại ở lần mở tiếp theo khi có sẵn.':''}`,'warn')+field(tr('Gõ XOA để xác nhận'),input('reset-confirm-word','','XOA')),[btn(tr('Xóa sạch dữ liệu'),'confirm-reset-workspace','','danger')]);return;
 }
 if(act==='confirm-reset-workspace'){
  C.assert(($('#reset-confirm-word')?.value||'').trim().toUpperCase()==='XOA','Vui lòng gõ chính xác XOA để xác nhận.');
  await flushFeedback();
  const current=await read();
  const rollback=await createRollbackSnapshot(current,{mode,courseId:COURSE_ID,appVersion:APP_VERSION,reason:'trước khi làm trống dữ liệu'});
  download(`${COURSE_ID}_Rollback_BeforeReset_${mode}_${new Date().toISOString().replace(/[:.]/g,'-')}.json`,JSON.stringify(rollback,null,2),'application/json');
  const ok=await write(s=>{
   const next={schema_version:C.SCHEMA_VERSION,revision:s.revision||0,created_at:C.now(),updated_at:C.now(),settings:{examiner:s.settings?.examiner||'Giảng viên',last_backup_export:s.settings?.last_backup_export||null,language:s.settings?.language||'vi',course_id:COURSE_ID},questions:[],students:[],exams:[],attempts:[],audit:[]};
   C.event(next,'WORKSPACE_CLEARED',{mode,course_id:COURSE_ID,rollback_checksum:rollback.checksum});
   return {replacementState:next};
  },'Đã làm trống dữ liệu.');
  if(ok){examId='';studentId='';attemptId='';selected.clear();remember();dialog.close();navigate('home');}else C.assert(false,'Làm trống dữ liệu chưa được áp dụng. Hãy thử lại.');
  return;
 }
}
/* Scoped delete and reset actions. Each handler names the exact scope and the counts
 * it affects; record-deleting steps download a rollback snapshot first. action()
 * dispatches here without awaiting, so the other actions keep their timing. */
const SCOPED_DELETE_ACTS=new Set(['clear-questions','confirm-clear-questions','clear-students','confirm-clear-students','reset-draw-history','confirm-reset-draw-history','reset-exam','confirm-reset-exam']);
async function scopedDeleteAction(act,el){
 if(act==='clear-questions'){
  const p=C.clearQuestionsPlan(S);C.assert(p.questions,'Ngân hàng đang trống.');
  modal(tr('Xóa toàn bộ câu hỏi'),note(`<b>${p.questions.toLocaleString('vi-VN')} câu hỏi</b> sẽ bị xóa khỏi ngân hàng.`+(p.history?` Kèm theo <b>${p.history}</b> lượt trong lịch sử quay và vòng quay hiện tại.`:' Lịch sử quay được đặt lại.'),'error')
   +`<p><b>Giữ nguyên:</b> ${p.studentsKept.toLocaleString('vi-VN')} sinh viên, ${p.examsKept} đợt thi, ${p.attemptsKept} lượt thi và toàn bộ điểm. Mỗi lượt thi đã lưu bản sao riêng của câu hỏi.</p>`
   +`<p class="tiny muted">Trước khi xóa, ứng dụng tự tải một bản sao hoàn tác (file JSON). Sau khi xóa, nạp ngân hàng mới trong trang Ngân hàng.</p>`,
   [btn(`Xóa ${p.questions.toLocaleString('vi-VN')} câu hỏi`,'confirm-clear-questions','','danger')]);
  return;
 }
 if(act==='confirm-clear-questions'){
  if(busy)return;
  const removed=C.clearQuestionsPlan(S).questions;
  const ok=await rollbackThen('BeforeClearQuestions','trước khi xóa ngân hàng câu hỏi',checksum=>write(s=>{C.clearQuestions(s,{rollbackChecksum:checksum});selected.clear();filter.page=0;},''));
  if(ok){dialog.close();toast(`Đã xóa ${removed.toLocaleString('vi-VN')} câu hỏi và đặt lại lịch sử quay. Bản sao hoàn tác đã được tải về.`);}
  return;
 }
 if(act==='clear-students'){
  C.assert(S.students.length,'Danh sách sinh viên đang trống.');
  const count=n=>Number(n).toLocaleString('vi-VN');
  const option=value=>{const p=C.clearStudentsPlan(S,{className:value});
    return `<label class="checklabel"><input type="radio" name="clear-students-scope" value="${h(value)}" ${value===(studentsClass||'')?'checked':''}><span>${value?`Lớp <b>${h(value)}</b>`:'<b>Toàn bộ học phần</b>'} — ${count(p.total)} sinh viên: <b>${count(p.ids.length)}</b> sẽ xóa${p.kept?`, <b>${count(p.kept)}</b> giữ lại vì đã có lượt thi`:''}</span></label>`;};
  modal(tr('Xóa toàn bộ sinh viên'),
   note(tr('Chỉ sinh viên <b>chưa có lượt thi</b> bị xóa. Sinh viên đã thi dù chỉ một lần được giữ lại, để điểm và lịch sử thi không bị mất.'),'warn')
   +'<p>Chọn phạm vi:</p>'+option('')+classes().map(option).join('')
   +`<p class="tiny muted">Đợt thi và ngân hàng câu hỏi được giữ nguyên. Trước khi xóa, ứng dụng tự tải một bản sao hoàn tác (file JSON).</p>`,
   [btn(tr('Xóa sinh viên'),'confirm-clear-students','','danger')]);
  const paint=()=>{const value=$('input[name="clear-students-scope"]:checked')?.value??'',n=C.clearStudentsPlan(S,{className:value}).ids.length,b=$('[data-act="confirm-clear-students"]');
   if(b){b.textContent=`Xóa ${count(n)} sinh viên`;b.disabled=!n;}};
  dialog.querySelectorAll('input[name="clear-students-scope"]').forEach(r=>r.addEventListener('change',paint));
  paint();
  return;
 }
 if(act==='confirm-clear-students'){
  if(busy)return;
  const className=$('input[name="clear-students-scope"]:checked')?.value??'';
  const p=C.clearStudentsPlan(S,{className});C.assert(p.ids.length,'Không có sinh viên nào để xóa trong phạm vi này.');
  const ok=await rollbackThen('BeforeClearStudents','trước khi xóa danh sách sinh viên',checksum=>write(s=>C.clearStudents(s,{className,rollbackChecksum:checksum}),''));
  if(ok){
   if(studentId&&!S.students.some(s=>s.student_id===studentId)){studentId='';attemptId='';}
   studentPage=0;remember();dialog.close();render();
   toast(`Đã xóa ${p.ids.length.toLocaleString('vi-VN')} sinh viên${p.kept?`, giữ lại ${p.kept.toLocaleString('vi-VN')} sinh viên đã có lượt thi`:''}. Bản sao hoàn tác đã được tải về.`);
  }
  return;
 }
 if(act==='reset-draw-history'){
  const p=C.resetDrawHistoryPlan(S);C.assert(p.history||p.bag||p.last,'Lịch sử quay đang trống.');
  modal(tr('Đặt lại lịch sử quay'),`<p><b>${p.history}</b> lượt trong lịch sử quay${p.cycle?` và vòng quay hiện tại (còn ${p.bag.toLocaleString('vi-VN')} câu)`:''} sẽ bị xóa. Bàn quay bắt đầu một vòng mới với toàn bộ câu hỏi.</p>`
   +note(tr('Không xóa câu hỏi, lượt thi hay điểm. Thao tác này không cần bản sao hoàn tác.'),'ok'),
   [btn(tr('Đặt lại lịch sử quay'),'confirm-reset-draw-history','','primary')]);
  return;
 }
 if(act==='confirm-reset-draw-history'){
  if(await write(s=>C.resetDrawHistory(s),'Đã đặt lại lịch sử quay. Bàn quay bắt đầu một vòng mới.'))dialog.close();
  return;
 }
 if(act==='reset-exam'){
  const e=currentExam();C.assert(e,'Hãy chọn đợt thi trước.');
  const p=C.resetExamPlan(S,e.id);
  C.assert(p.unfinished||p.completed||p.absent,'Đợt thi này chưa có lượt thi nào.');
  modal(`Đặt lại kỳ thi «${h(e.name)}»`,
   `<ul class="plainlist"><li>${p.unfinished?`<b>${p.unfinished}</b> lượt thi chưa hoàn tất — sẽ bị xóa. Những sinh viên này rút đề lại từ đầu.`:'Không có lượt thi chưa hoàn tất.'}</li>`+(p.completed||p.absent?`<li><b>${p.completed}</b> lượt đã chốt điểm${p.absent?` và <b>${p.absent}</b> lượt vắng`:''} — <span id="reset-exam-fate">được giữ nguyên</span>.</li>`:'<li>Chưa có lượt đã chốt điểm.</li>')+`</ul>`
   +(p.completed||p.absent?`<label class="checklabel"><input type="checkbox" id="reset-exam-all"> Xóa cả ${p.completed} lượt đã chốt điểm${p.absent?` và ${p.absent} lượt vắng`:''} của đợt thi này. Điểm của đợt thi sẽ bị xóa.</label>`:'')
   +`<div id="reset-exam-word" hidden>${field(tr('Gõ XOA để xác nhận xóa điểm'),input('reset-exam-confirm','','XOA'))}</div>`
   +note(tr('Đợt thi, sinh viên và ngân hàng câu hỏi được giữ nguyên. Trước khi xóa, ứng dụng tự tải một bản sao hoàn tác (file JSON).'),'warn'),
   [btn(tr('Đặt lại kỳ thi'),'confirm-reset-exam','','danger')]);
  $('#reset-exam-all')?.addEventListener('change',ev=>{$('#reset-exam-word').hidden=!ev.target.checked;const fate=$('#reset-exam-fate');if(fate)fate.textContent=ev.target.checked?'sẽ bị xóa':'được giữ nguyên';});
  return;
 }
 if(act==='confirm-reset-exam'){
  if(busy)return;
  const e=currentExam();C.assert(e,'Hãy chọn đợt thi trước.');
  const includeCompleted=$('#reset-exam-all')?.checked??false;
  if(includeCompleted)C.assert(($('#reset-exam-confirm')?.value||'').trim().toUpperCase()==='XOA','Vui lòng gõ chính xác XOA để xác nhận xóa điểm.');
  const p=C.resetExamPlan(S,e.id);
  const ok=await rollbackThen('BeforeExamReset','trước khi đặt lại kỳ thi',checksum=>write(s=>C.resetExam(s,e.id,{includeCompleted,rollbackChecksum:checksum}),''));
  if(ok){attemptId='';remember();dialog.close();publish();toast(`Đã xóa ${p.unfinished+(includeCompleted?p.completed+p.absent:0)} lượt thi của đợt thi${includeCompleted?', gồm cả điểm đã chốt.':'; điểm đã chốt được giữ nguyên.'}`);}
  return;
 }
 return false;
}
function buildCommandItems(query=''){
 const q=C.normalize(query);
 const items=[
  {group:tr('Điều hướng'),icon:'home',label:tr('Tổng quan'),sub:'Alt + 1',act:'nav',view:'home'},
  {group:tr('Điều hướng'),icon:'exam',label:tr('Phòng thi'),sub:'Alt + 2',act:'nav',view:'exam'},
  {group:tr('Điều hướng'),icon:'bank',label:tr('Ngân hàng'),sub:'Alt + 3',act:'nav',view:'bank'},
  {group:tr('Điều hướng'),icon:'students',label:tr('Lớp & sinh viên'),sub:'Alt + 4',act:'nav',view:'students'},
  {group:tr('Điều hướng'),icon:'grades',label:tr('Bảng điểm'),sub:'Alt + 5',act:'nav',view:'grades'},
  {group:tr('Điều hướng'),icon:'analytics',label:tr('Phân tích'),sub:'Alt + 6',act:'nav',view:'analytics'},
  {group:tr('Điều hướng'),icon:'download',label:tr('Biểu mẫu'),sub:'',act:'nav',view:'templates'},
  {group:tr('Điều hướng'),icon:'backup',label:tr('Cài đặt & sao lưu'),sub:'Alt + 7',act:'nav',view:'backup'},
  {group:tr('Thao tác nhanh'),icon:'plus',label:tr('Thêm câu hỏi'),sub:'',act:'new-question'},
  {group:tr('Thao tác nhanh'),icon:'plus',label:tr('Tạo lớp nhanh'),sub:'',act:'new-class'},
  {group:tr('Thao tác nhanh'),icon:'plus',label:tr('Tạo đợt thi'),sub:'',act:'new-exam'},
  {group:tr('Thao tác nhanh'),icon:'desktop',label:tr('Mở màn chiếu'),sub:'',act:'projector'},
  {group:tr('Thao tác nhanh'),icon:'exam',label:tr('Mở màn quay câu hỏi nhanh'),sub:'',act:'goto-roulette'},
  {group:tr('Thao tác nhanh'),icon:'download',label:tr('Xuất bảng điểm Excel'),sub:'',act:'export-xlsx'},
  {group:tr('Thao tác nhanh'),icon:'backup',label:tr('Tải bản sao JSON'),sub:'',act:'export-backup'},
  {group:tr('Thao tác nhanh'),icon:getTheme()==='dark'?'sun':'moon',label:getTheme()==='dark'?tr('Chuyển giao diện sáng'):tr('Chuyển giao diện tối'),sub:'',act:'theme'},
  {group:tr('Thao tác nhanh'),icon:'help',label:tr('Đổi ngôn ngữ hiển thị'),sub:langLabel(),act:'lang'}
 ];
 const matched=items.filter(it=>!q||C.normalize(it.label+' '+it.group).includes(q));
 if(q&&S){
  const stuHits=S.students.filter(st=>C.normalize(st.student_id+' '+st.full_name+' '+st.class_name).includes(q)).slice(0,5);
  for(const st of stuHits){
   matched.push({group:tr('Sinh viên'),icon:'students',label:`${st.full_name} (${st.student_id})`,sub:st.class_name,act:S.exams.some(e=>e.class_name===st.class_name)?'go-student':'edit-student',id:st.student_id});
  }
  const qHits=S.questions.filter(x=>x.review_status!=='ARCHIVED'&&C.normalize((x.prompt_vi||'')+' '+(x.prompt_en||'')+' '+x.id+' '+(x.topic_vi||'')).includes(q)).slice(0,5);
  for(const x of qHits){
   const text=String(x.prompt_vi||x.prompt_en||x.id).slice(0,68);
   matched.push({group:tr('Câu hỏi'),icon:'bank',label:text,sub:x.id,act:'edit-question',id:x.id});
  }
 }
 return matched;
}
function renderCommandResults(){
 const host=$('#cmd-results');if(!host)return;
 const items=buildCommandItems(cmdQuery);
 cmdActiveIdx=Math.min(Math.max(0,cmdActiveIdx),Math.max(0,items.length-1));
 if(!items.length){
  host.innerHTML=`<div class="v12-cmd-empty" role="presentation">${trf('Không tìm thấy lệnh, sinh viên hay câu hỏi cho “{q}”.',{q:h(cmdQuery)})}</div>`;
  $('#cmd-search')?.removeAttribute('aria-activedescendant');
  return;
 }
 let lastGroup='';
 host.innerHTML=items.map((it,i)=>{
  const head=it.group!==lastGroup?(lastGroup=it.group,`<div class="v12-cmd-group" role="presentation">${h(it.group)}</div>`):'';
  const attrs=`data-act="${it.act}"${it.view?` data-view="${it.view}"`:''}${it.id?` data-id="${h(it.id)}"`:''} data-cmd-idx="${i}"`;
  const selected=i===cmdActiveIdx;
  return `${head}<button type="button" id="cmd-option-${i}" role="option" aria-selected="${selected}" class="${selected?'is-selected':''}" ${attrs}><span class="command-icon">${ico(it.icon)}</span><span class="v12-cmd-label">${h(it.label)}</span><span class="command-sub">${h(it.sub)}</span></button>`;
 }).join('');
 $('#cmd-search')?.setAttribute('aria-activedescendant',`cmd-option-${cmdActiveIdx}`);
}
function openCommands(){
 cmdQuery='';cmdActiveIdx=0;
 modal(tr('Tìm nhanh & điều hướng'),`<div class="v12-cmd-search">${ico('search')}<input id="cmd-search" type="search" role="combobox" aria-expanded="true" aria-controls="cmd-results" aria-autocomplete="list" aria-haspopup="listbox" placeholder="Gõ tên lệnh, sinh viên hoặc câu hỏi..." autocomplete="off" aria-label="Tìm nhanh lệnh, sinh viên hoặc câu hỏi"></div><div id="cmd-results" class="commandlist" role="listbox" aria-label="Kết quả tìm nhanh"></div><div class="command-hint">Dùng ↑ ↓ để chọn, Enter để mở, ESC để đóng.</div>`);
 dialog.classList.add('command-overlay');
 renderCommandResults();
 const inp=$('#cmd-search');
 inp?.addEventListener('input',()=>{cmdQuery=inp.value;cmdActiveIdx=0;renderCommandResults();});
 inp?.addEventListener('keydown',ev=>{
  const total=document.querySelectorAll('#cmd-results [data-cmd-idx]').length;
  if(ev.key==='Escape'){ev.preventDefault();dialog.close();}
  else if(ev.key==='ArrowDown'&&total){ev.preventDefault();cmdActiveIdx=(cmdActiveIdx+1)%total;renderCommandResults();document.querySelector(`#cmd-results [data-cmd-idx="${cmdActiveIdx}"]`)?.scrollIntoView({block:'nearest'});}
  else if(ev.key==='ArrowUp'&&total){ev.preventDefault();cmdActiveIdx=(cmdActiveIdx-1+total)%total;renderCommandResults();document.querySelector(`#cmd-results [data-cmd-idx="${cmdActiveIdx}"]`)?.scrollIntoView({block:'nearest'});}
  else if(ev.key==='Enter'){ev.preventDefault();const target=document.querySelector(`#cmd-results [data-cmd-idx="${cmdActiveIdx}"]`);if(target){const act=target.dataset.act;if(act!=='nav')dialog.close();action(act,target).catch(err=>toast(err.message,true));}}
 });
 setTimeout(()=>inp?.focus(),20);
}
window.addEventListener('keydown',e=>{
 if(dialog.open&&e.key==='Tab'){
  const items=[...dialog.querySelectorAll('button:not(:disabled),input:not(:disabled):not([type="hidden"]),select:not(:disabled),textarea:not(:disabled),summary,a[href],[tabindex]:not([tabindex="-1"])')].filter(el=>(el.checkVisibility?el.checkVisibility({checkVisibilityCSS:true}):el.getClientRects().length>0));
  if(!items.length){e.preventDefault();return;}
  const first=items[0],last=items[items.length-1],active=document.activeElement;
  if(!dialog.contains(active)){e.preventDefault();(e.shiftKey?last:first).focus();}
  else if(e.shiftKey&&(active===first||active===dialog)){e.preventDefault();last.focus();}
  else if(!e.shiftKey&&active===last){e.preventDefault();first.focus();}
 }
 if(document.querySelector('.c9-overlay'))return;
 if(document.body.classList.contains('menu-open')&&!dialog.open){
  if(e.key==='Escape'){e.preventDefault();setMobileMenu(false);return;}
  if(e.key==='Tab'){const controls=[...$('.sidebar').querySelectorAll('button,a[href],select,input')].filter(el=>!el.disabled&&el.getClientRects().length);const i=controls.indexOf(document.activeElement);e.preventDefault();controls[(i+(e.shiftKey?-1:1)+controls.length)%controls.length].focus();return;}
 }
 if(!S)return;
 const interactive=/^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(document.activeElement?.tagName||'');
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();if(!dialog.open)openCommands();return;}
 if(!interactive&&!dialog.open&&e.altKey&&!e.ctrlKey&&!e.metaKey&&/^[1-7]$/.test(e.key)){
  e.preventDefault();const views=['home','exam','bank','students','grades','analytics','backup'];flushFeedback().then(()=>{document.body.classList.remove('menu-open');navigate(views[Number(e.key)-1]);}).catch(err=>toast(err.message,true));return;
 }
 if(view==='exam'&&!dialog.open&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName||'')){
  const a=currentAttempt(),k=e.key.toLowerCase();
  if((e.code==='Space'||k==='t')&&a?.assignments?.length&&a.status!=='COMPLETED'&&a.status!=='ABSENT'&&a.status!=='PAUSED'){
   if(e.code==='Space'&&document.activeElement?.tagName==='BUTTON')return;
   e.preventDefault();const x=C.activeAssignments(a).find(item=>item.slot===a.visible_slot);
   if(x)action('timer',{dataset:{action:x.timer.end_at===null?'start':'pause'}}).catch(err=>toast(err.message,true));
  }else if(k==='r'&&currentExam()&&studentId){
   e.preventDefault();
   if(!a?.assignments?.length)action('draw',{}).catch(err=>toast(err.message,true));
   else if(!C.activeAssignments(a)[1]?.exposed_at&&a.status!=='COMPLETED')action('reveal',{}).catch(err=>toast(err.message,true));
  }else if((k==='1'||k==='2')&&a?.assignments?.length&&a.status!=='PAUSED'&&a.status!=='ABSENT'){
   e.preventDefault();action('slot',{dataset:{slot:k}}).catch(err=>toast(err.message,true));
  }else if(k==='n'&&currentExam()){
   e.preventDefault();action('next-student',{}).catch(err=>toast(err.message,true));
  }
 }
});
dialog.addEventListener('close',()=>{dialog.classList.remove('command-overlay');if(dialog.returnFocus?.isConnected)dialog.returnFocus.focus();else $('#content')?.focus();});
if(!('closedBy' in HTMLDialogElement.prototype)){
 let downOnBackdrop=false;
 dialog.addEventListener('pointerdown',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();downOnBackdrop=e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom;}else downOnBackdrop=false;});
 dialog.addEventListener('pointerup',e=>{if(!downOnBackdrop||e.target!==dialog)return;const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();downOnBackdrop=false;});
}
if(!window.CSS?.supports?.('container-type: scroll-state')){
 let lastScrollY=window.scrollY;
 window.addEventListener('scroll',()=>{const y=window.scrollY;document.body.classList.toggle('is-scrolled-down',y>80&&y>lastScrollY);lastScrollY=y;},{passive:true});
}

let rollBusy=false;
/** Move to the next student in the class who has no completed attempt yet.
 *  Returns true when a student was selected, false when the class is finished. */
async function advanceToNextStudent(){
 const list=S.students.filter(s=>s.class_name===currentExam()?.class_name);
 if(!list.length)return false;
 const start=list.findIndex(s=>s.student_id===studentId);
 for(let n=1;n<=list.length;n++){
  const s=list[(start+n)%list.length];
  if(!S.attempts.some(a=>a.exam_id===examId&&a.student_id===s.student_id&&a.status==='COMPLETED')){
   studentId=s.student_id;attemptId='';examStudentTerm='';remember();render();publish();
   toast(`Chuyển sang ${s.full_name}. Bấm "Rút câu" để bắt đầu.`);
   return true;
  }
 }
 toast(tr('Danh sách đã hoàn tất. Hãy xuất backup và bảng điểm.'));
 return false;
}
async function rollQuestions(){stopSpeech();
 if(rollBusy||busy)return;
 C.assert(currentExam()&&studentId,'Vui lòng chọn đợt thi và sinh viên trước');
 const student=S.students.find(s=>s.student_id===studentId);
 C.assert(student,'Vui lòng chọn sinh viên trước khi quay');
 rollBusy=true;
 const useHeadless=getMotionMode()==='focused';
 try {
  await casinoDraw({studentName:student.full_name,studentId:student.student_id,course:{id:COURSE_META.label,title:COURSE_META.title,topics:TOPICS},headless:useHeadless,
   // The pair is locked by the authoritative transaction BEFORE the first reel moves.
   lock:async()=>{
    let result;
    await transact(s=>{
     const a=C.createAttempt(s,examId,studentId);
     C.drawPair(s,a.id);attemptId=a.id;
     const first=C.activeAssignments(a).find(x=>x.slot===1);
     result={id:first.snapshot.id,lecture:first.snapshot.lecture_ids[0],prompt:first.snapshot.prompt_vi||first.snapshot.task_vi||first.snapshot.prompt_en,case_intro:first.snapshot.case_intro_vi||first.snapshot.context_vi||''};
    });
    remember();
    S=await read();publish(C.publicProjection(currentAttempt(),S?.settings.language));
    return result;
   },
   finish:async()=>{
    rollBusy=false;_rollDTO=null;
    await refresh();
   }
  });
 }catch(error){toast(error.message,true);await refresh();}
 finally{rollBusy=false;_rollDTO=null;publish();}
 // The question is on screen now: read it aloud automatically.
 if(!rollBusy&&currentAttempt()?.assignments?.length)await speakVisibleQuestion({automatic:true});
}
async function revealSecondWithShow(){stopSpeech();
 if(rollBusy||busy)return;
 await flushFeedback();
 const a=currentAttempt();C.assert(a&&studentId,'Vui lòng chọn sinh viên và rút đề trước');
 const student=S.students.find(s=>s.student_id===studentId);
 rollBusy=true;
 const useHeadless=getMotionMode()==='focused';
 try {
  await casinoDraw({studentName:student?.full_name||'',studentId,slot:2,course:{id:COURSE_META.label,title:COURSE_META.title,topics:TOPICS},headless:useHeadless,
   lock:async()=>{
    // Q2 was sealed by the first draw; only its exposure is transacted here.
    await transact(s=>C.revealSecond(s,a.id));
    const saved=await read();S=saved;const attempt=saved.attempts.find(x=>x.id===a.id);
    const second=C.activeAssignments(attempt).find(x=>x.slot===2);
    C.assert(second?.exposed_at,'Second question could not be revealed');
    publish(C.publicProjection(attempt,S?.settings.language));
    return {id:second.snapshot.id,lecture:second.snapshot.lecture_ids[0],prompt:second.snapshot.prompt_vi||second.snapshot.task_vi||second.snapshot.prompt_en,case_intro:second.snapshot.case_intro_vi||second.snapshot.context_vi||''};
   },finish:async()=>{
    rollBusy=false;_rollDTO=null;
    await refresh();
   }
  });
 }catch(error){toast(error.message,true);await refresh();}
 finally{rollBusy=false;_rollDTO=null;publish();}
 // Q2 is now on screen: read it aloud automatically.
 if(!rollBusy)await speakVisibleQuestion({automatic:true});
}
async function seedDemoShowcase(){
 if(mode!=='demo'||COURSE_ID!=='HSB3102E')return;
 const showcase=new URLSearchParams(location.search).get('showcase')==='1';
 const fictional=a=>/^DEMO\d+$/.test(a.student_id)&&a.status==='COMPLETED'&&a.assignments.length>0&&a.assignments.every(x=>x.feedback==='Demo score — fictional student answer');
 const snapshot=await read();if(!snapshot)return;
 // Trial mode must open every sample student at the draw ceremony. Only the
 // fictional showcase rows are removed; instructor-graded attempts are kept.
 if(!showcase){
  if(!snapshot.attempts.some(fictional))return;
  await transact(s=>{const removed=s.attempts.filter(fictional).length;s.attempts=s.attempts.filter(a=>!fictional(a));C.event(s,'DEMO_SHOWCASE_RESET',{removed});return {value:removed};});
  return;
 }
 if(snapshot.settings.demo_showcase_v4||snapshot.attempts.length)return;
 await transact(s=>{
  const e=s.exams[0];if(!e||s.questions.length<100)return {value:false};
  const examples=[[2,2,1,2,1.5,.5],[2,1.5,1,2,2,1],[1.5,1.5,1,2,1.5,.5],[2,2,.5,2,1,1],[1.5,2,1,1.5,1.5,1],[2,2,1,1.5,2,1],[2,1,1,2,2,.5],[1.5,1.5,.5,2,1,1]];
  const sample=s.students.slice(-examples.length);for(const [i,student] of sample.entries()){
   const a=C.createAttempt(s,e.id,student.student_id);C.drawPair(s,a.id);
   const [q1,q2]=C.activeAssignments(a);const scores=examples[i];
   C.saveGrade(s,a.id,q1.id,scores.slice(0,3),'Demo score — fictional student answer',a.revision);
   C.revealSecond(s,a.id);
   C.saveGrade(s,a.id,q2.id,scores.slice(3),'Demo score — fictional student answer',a.revision);
   C.completeAttempt(s,a.id);
  }
  s.settings.demo_showcase_v4=true;
  C.event(s,'DEMO_PREVIEW_SCORES_CREATED',{count:sample.length,only_demo:true});
  return {value:true};
 });
}
async function seedVietnameseBank(){
 if(COURSE_ID!=='HSB3102E')return;
 const state=await read();
 if(state?.settings?.[VIETNAMESE_BANK_SEED_FLAG]
  &&Number(state.settings[VIETNAMESE_BANK_REVISION_FLAG])>=5)return;
 const r=await fetch('./data/curated-bank.json',{cache:'no-cache'});
 C.assert(r.ok,'Không thể tải ngân hàng HSB3102E gồm 500 câu tiếng Việt.');
 const payload=await r.json();
 validateVietnamesePayload(payload);
 await transact(s=>s.settings[VIETNAMESE_BANK_SEED_FLAG]
  ?updateVietnameseBankContent(s,payload,mode)
  :installVietnameseBank(s,payload,mode));
}
/* Demo starter workspace: only populates in explicit demo mode (?demo=1).
 * Real mode always starts completely empty with zero sample data. */
const STARTER_COURSE=COURSE_ID===DEFAULT_COURSE.id&&COURSE.school==='DEMO';
async function seedStarterBank(){
 if(!STARTER_COURSE||mode!=='demo')return;
 const cur=await read();
 if(!cur?.settings?.[STARTER_BANK_FLAG]){
  const r=await fetch('./data/demo-bank.json',{cache:'no-cache'});
  if(r.ok){
   const payload=await r.json();
   if(payload?.kind===STARTER_BANK_KIND){
    validateStarterPayload(payload);
    await transact(s=>installStarterBank(s,payload));
   }
  }
 }
 const after=await read();
 if(after&&(!after.students?.length||!after.exams?.length)){
  await transact(s=>{
   if(!s.students.length){
    for(let i=1;i<=20;i++)s.students.push({student_id:`DEMO${String(i).padStart(3,'0')}`,full_name:`Sinh viên mẫu ${String(i).padStart(2,'0')}`,class_name:'HSB-DEMO'});
   }
   if(!s.exams.length){
    s.exams.push({id:'exam-demo',name:'Giữa kỳ - Lớp thử nghiệm',class_name:'HSB-DEMO',lectures:[1,2,3,4,5,6,7,8],difficulty:['standard','stretch'],allow_same_lecture:false,allow_reuse:false,integrated:true,time_limit_seconds:120,created_at:C.now()});
   }
   return {value:true};
  });
 }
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
document.addEventListener('click',async e=>{const el=e.target.closest('[data-act]');if(!el||el.disabled)return;if(el.closest('#cmd-results')&&dialog.open&&el.dataset.act!=='nav')dialog.close();try{await action(el.dataset.act,el);}catch(error){toast(error.message,true);}});
window.addEventListener('hashchange',()=>{view=resolveViewHash(location.hash);if(S)render();});
channel.onmessage=async()=>{
 // Do not overwrite a typed unsaved comment when another tab writes.
 const el=$('#feedback');if(el&&document.activeElement===el){toast('D\u1eef li\u1ec7u thay \u0111\u1ed5i \u1edf tab kh\u00e1c. L\u01b0u/xem l\u1ea1i tr\u01b0\u1edbc khi ch\u1ea5m.',true);return;}
 await refresh();
};
window.addEventListener('beforeunload',e=>{const a=S&&currentAttempt(),x=a&&C.activeAssignments(a).find(x=>x.slot===a.visible_slot),el=$('#feedback');if(busy||(el&&x&&el.value!==x.feedback)){e.preventDefault();e.returnValue='';}});
/** A workspace written by an earlier version may hold questions as DRAFT, because that
 *  version held the replacement bank back until a faculty sign-off. Loading a question is
 *  now the acceptance, so the record is stamped APPROVED once — the status is only a label
 *  the instructor can see and change; it never gated the draw and does not gate it now.
 *
 *  Archived questions are left archived: retiring a question is a deliberate instructor
 *  action, not something a migration may undo. Historical attempt snapshots are never
 *  touched. */
async function acceptLoadedQuestions(){
 if(COURSE_ID!=='HSB3102E')return;
 const state=await read();
 if(!state||state.settings?.[LOADED_QUESTIONS_FLAG])return;
 await transact(s=>{
  if(s.settings[LOADED_QUESTIONS_FLAG])return {value:0};
  let accepted=0;
  for(const q of s.questions){
   if(q.review_status==='DRAFT'){
    q.review_status='APPROVED';
    q.approved_by=q.approved_by||'LOADED';
    q.approved_at=q.approved_at||C.now();
    accepted++;
   }
  }
  s.settings[LOADED_QUESTIONS_FLAG]=true;
  if(accepted)C.event(s,'LOADED_QUESTIONS_ACCEPTED',{accepted,rule:'A question loaded into the workspace is usable without a separate approval step.'});
  return {value:accepted};
 });
}

const REAL_ROSTER_FLAG='real_roster_mas4_v1';
const DEMO_ROSTER_FLAG='anonymous_demo_mas4_60_v1';
async function seedDemoRoster(){
 if(mode!=='demo'||COURSE_ID!=='HSB3102E')return;
 const state=await read();if(!state)return;
 if(state.settings?.[DEMO_ROSTER_FLAG]&&state.students.filter(s=>s.class_name==='HSB3102E/MAS4 · Demo ẩn danh').length===60)return;
 await transact(s=>{
  const className='HSB3102E/MAS4 · Demo ẩn danh',existing=new Map(s.students.map(student=>[student.student_id,student]));
  for(let i=1;i<=60;i++){
   const studentId=`DEMO${String(i).padStart(3,'0')}`,student=existing.get(studentId);
   if(student){student.full_name=`Sinh viên mẫu ${String(i).padStart(2,'0')}`;student.class_name=className;}
   else s.students.push({student_id:studentId,full_name:`Sinh viên mẫu ${String(i).padStart(2,'0')}`,class_name:className});
  }
  let exam=s.exams.find(item=>item.id==='exam-demo');
  if(!exam){exam={id:'exam-demo',created_at:C.now()};s.exams.push(exam);}
  Object.assign(exam,{
   name:'Vấn đáp giữa kỳ · HSB3102E/MAS4 (demo ẩn danh)',class_name:className,
   lectures:[1,2,3,4,5,6,7,8],difficulty:['standard','stretch'],
   allow_same_lecture:false,allow_reuse:false,integrated:true,time_limit_seconds:120
  });
  s.settings[DEMO_ROSTER_FLAG]=true;
  C.event(s,'ANONYMOUS_DEMO_CLASS_READY',{class_name:className,students:60,source:'synthetic demo roster'});
  return {value:60};
 });
}
async function seedRealRoster(){
 if(mode==='demo'||COURSE_ID!=='HSB3102E')return;
 const state=await read();
 if(!state)return;
 if(state.settings?.[REAL_ROSTER_FLAG]&&state.students.some(s=>s.class_name==='HSB3102E/MAS4')&&state.exams.some(e=>e.id==='exam-mas4'||e.class_name==='HSB3102E/MAS4'))return;
 try{
  const r=await fetch('./data/roster-mas4.json',{cache:'no-cache'});
  if(!r.ok)return;
  const roster=await r.json();
  if(!Array.isArray(roster)||!roster.length)return;
  await transact(s=>{
   const existing=new Set(s.students.map(x=>x.student_id));
   let added=0;
   for(const st of roster){
    if(!existing.has(st.student_id)){
     s.students.push({student_id:st.student_id,full_name:st.full_name,class_name:st.class_name});
     existing.add(st.student_id);
     added++;
    }
   }
   if(!s.exams.some(e=>e.id==='exam-mas4'||e.class_name==='HSB3102E/MAS4')){
    s.exams.push({
     id:'exam-mas4',
     name:'Vấn đáp Giữa kỳ — HSB3102E/MAS4',
     class_name:'HSB3102E/MAS4',
     lectures:[1,2,3,4,5,6,7,8],
     difficulty:['standard','stretch'],
     allow_same_lecture:false,
     allow_reuse:false,
     integrated:true,
     time_limit_seconds:120,
     created_at:C.now()
    });
   }
   s.settings[REAL_ROSTER_FLAG]=true;
   if(added)C.event(s,'REAL_ROSTER_SEEDED',{class_name:'HSB3102E/MAS4',added,total_students:s.students.length});
   return {value:added};
  });
 }catch(error){console.error('Real roster seed failed',error);}
}

/* ---------- service worker: explicit, exam-safe updates ----------
 * sw.js never activates itself on install. A new worker waits until the operator
 * confirms here, and this app refuses to swap versions while an attempt is live
 * (IN_PROGRESS / READY / PAUSED). With no live attempt the banner offers "Cập nhật ngay";
 * otherwise it explains the update will be available after the exam/closeout.
 * Nothing is posted to the worker automatically. */
const LIVE_ATTEMPT_STATUSES=['IN_PROGRESS','READY','PAUSED'];
let waitingWorker=null,pendingReload=false,updateNoticeDismissed=false;
function hasLiveAttempt(){return Boolean(S?.attempts?.some(a=>LIVE_ATTEMPT_STATUSES.includes(a.status)));}
function updateNoticeState(){return waitingWorker&&!updateNoticeDismissed?(hasLiveAttempt()?'live':'ready'):'';}
function updateNoticeHTML(){
 const state=updateNoticeState();
 if(!state)return '';
 const message=state==='live'
  ?'Đã có bản cập nhật mới. Bản cập nhật sẽ được áp dụng sau khi kết thúc hoặc đóng lượt thi đang mở.'
  :'Đã có bản cập nhật mới cho Oral Exam Studio.';
 const actions=state==='live'
  ?btn(tr('Đóng thông báo'),'dismiss-update')
  :`${btn(tr('Cập nhật ngay'),'apply-update','','primary')}${btn(tr('Để sau'),'dismiss-update')}`;
 return `<div class="note ${state==='live'?'warn':'ok'}" role="status" aria-live="polite" data-update-notice="${state}">${h(message)}<div class="btnrow">${actions}</div></div>`;
}
function dismissServiceWorkerUpdate(){updateNoticeDismissed=true;render();}
function applyServiceWorkerUpdate(){
 if(!waitingWorker||hasLiveAttempt())return; // never swap versions under a live attempt
 pendingReload=true;
 waitingWorker.postMessage({type:'SKIP_WAITING'});
}
function showUpdateNotice(worker){
 waitingWorker=worker;
 updateNoticeDismissed=false;
 if(S)render();
}
function watchServiceWorker(registration){
 if(registration.waiting)showUpdateNotice(registration.waiting);
 registration.addEventListener('updatefound',()=>{
  const installing=registration.installing;
  if(!installing)return;
  installing.addEventListener('statechange',()=>{
   // Installed while an older worker controls the page = an update is waiting.
   if(installing.state==='installed'&&navigator.serviceWorker.controller)showUpdateNotice(installing);
  });
 });
}
function registerServiceWorker(){
 if(!('serviceWorker' in navigator))return;
 navigator.serviceWorker.addEventListener('controllerchange',()=>{
  if(!pendingReload)return;
  pendingReload=false;
  location.reload();
 });
 navigator.serviceWorker.register('./sw.js').then(watchServiceWorker).catch(()=>{});
}

async function boot(){
 document.title=`${COURSE_META.label} | Oral Exam Studio`;
 if(location.protocol==='file:'){$('#boot-message').textContent='Run a local HTTP server or visit the Netlify website, not file://.';return;}
 try{
  const existing=await read();
  if(!existing)await initialize([]);
  try{await seedVietnameseBank();}catch(error){console.error('Bank seed failed',error);}
  try{await cleanRealStarterData();}catch(error){console.error('Starter cleanup failed',error);}
  try{await seedStarterBank();}catch(error){console.error('Starter bank seed failed',error);}
  try{await acceptLoadedQuestions();}catch(error){console.error('Question acceptance failed',error);}
  await seedDemoRoster();
  await seedDemoShowcase();
  await seedRealRoster();
  await refresh();
  if(!studentId&&S.students.length){
   const match=S.students.find(s=>s.class_name===currentExam()?.class_name)||S.students[0];
   studentId=match.student_id;attemptId='';remember();render();
  }
  registerServiceWorker();
 }catch(error){$('#boot-message').textContent='Không thể khởi tạo ngân hàng: '+error.message;console.error(error);}
}
boot();
