/* Pure domain logic. No network, database, DOM, or hidden AI dependency. */
export const SCHEMA_VERSION = 1;
import {currentCourse} from './courses.js';
import {isExamQualityReady as assessmentReady,assessmentQualityIssues,facultyReviewRecord,isFacultySignedOff} from './assessment-quality.js';
import {isStructuredExamReady,structuredQuestionIssues} from './structured-quality.js';
export {structuredQuestionIssues,isStructuredExamReady};
export {assessmentQualityIssues,facultyReviewRecord,isFacultySignedOff};
export const isExamQualityReady=assessmentReady;
/* Every question in the workspace is usable. A question the instructor loaded is
 * accepted as it is: no approval step, no automatic validation, no quality check, and no
 * gate setting. The only exclusions are an explicitly retired (ARCHIVED) question and a
 * row that cannot be placed in an exam because it declares no lecture — the same rule
 * eligible() applies, so the number shown in the UI is the number that can be drawn. */
export const qualityBank=state=>(state?.questions||[]).filter(q=>assessmentReady(q,{course:currentCourse().id})
 &&Array.isArray(q.lecture_ids)&&q.lecture_ids.length>0&&!q.conversion_required);
export const LECTURES = [
 'Data, Databases & AI-Powered Decisions', 'Data Quality & Trustworthy AI',
 'Business Requirements & Data Models', 'Relational Thinking, ERDs & Keys',
 'Functional Dependencies & Normalization', 'SQL & AI-Assisted Queries',
 'Reporting & KPIs', 'Governance & AI Data Agents'
];
export const courseTopics=()=>currentCourse().topics;
export const clone = value => structuredClone(value);
export const uid = (prefix='id') => `${prefix}-${crypto.randomUUID()}`;
export const now = () => new Date().toISOString();
export function assert(condition, message) { if (!condition) throw new Error(message); }
export function randomIndex(n, get = a => crypto.getRandomValues(a)) {
 assert(Number.isSafeInteger(n) && n > 0 && n <= 0x100000000, 'Invalid random range');
 const bound = Math.floor(0x100000000 / n) * n, a = new Uint32Array(1);
 do { get(a); } while (a[0] >= bound);
 return a[0] % n;
}
export function normalize(s) { return String(s ?? '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim(); }
function detectCSVDelimiter(text){
 const counts={',':0,';':0,'\t':0};
 let quoted=false;
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(quoted){
   if(c==='"'&&text[i+1]==='"')i++;
   else if(c==='"')quoted=false;
  }else if(c==='"')quoted=true;
  else if(c==='\n'||c==='\r'){if(counts[',']||counts[';']||counts['\t'])break;}
  else if(c in counts)counts[c]++;
 }
 if(counts[';']>counts[',']&&counts[';']>=counts['\t'])return ';';
 if(counts['\t']>counts[',']&&counts['\t']>counts[';'])return '\t';
 return ',';
}
export function parseCSV(input) {
 const text = String(input).replace(/^\uFEFF/, ''); const rows = [];
 const sep = detectCSVDelimiter(text);
 let row=[], cell='', quoted=false, afterQuote=false;
 for (let i=0; i<text.length; i++) {
  const c=text[i];
  if (quoted) {
   if(c==='"' && text[i+1]==='"'){ cell+='"'; i++; }
   else if(c==='"'){quoted=false;afterQuote=true;} else cell+=c;
  } else if(c==='"' && !cell && !afterQuote) quoted=true;
  else if(c===sep){row.push(cell);cell='';afterQuote=false;}
  else if(c==='\n'||c==='\r') {
   if(c==='\r' && text[i+1]==='\n')i++;
   row.push(cell); if(row.some(v=>v.trim()))rows.push(row);
   row=[];cell='';afterQuote=false;
  } else {
   if(afterQuote && c!==' ' && c!=='\t')throw new Error('CSV: unexpected text after closing quote');
   if(!afterQuote)cell+=c;
  }
 }
 assert(!quoted,'CSV: unclosed quoted field');
 row.push(cell);if(row.some(v=>v.trim()))rows.push(row);
 return rows;
}
/* CSV injection guard: a cell is neutralised when its first *meaningful* character is a
   formula trigger. Leading whitespace, BOMs and C0/C1 control characters are skipped
   (they are what a spreadsheet strips before parsing), so "\u0000=1+1" is caught too. */
export function safeCell(value) {
 const s=String(value??''); return /^[\s\uFEFF\u0000-\u001F\u007F-\u009F]*[=+@-]/u.test(s) ? "'"+s : s;
}
/* RFC 4180: quote every cell, double embedded quotes, and keep bare \r and \n inside a
   quoted cell so a spreadsheet cannot be tricked into starting a new row or command. */
export function toCSV(rows, protect=true) {
 const cell=v=>{const s=protect?safeCell(v):String(v??'');return '"'+s.replace(/"/g,'""').replace(/\r\n?/g,'\n').replace(/\n/g,'\\n')+'"';};
 return '\uFEFF'+rows.map(row=>row.map(cell).join(',')).join('\r\n');
}
/* The 2/2/1 maxima every question is scored against. A loaded question may arrive
 * without a rubric; it is still graded, out of the standard 2/2/1. */
export const DEFAULT_RUBRIC_MAX=[2,2,1];
export const rubricMaxima=rubric=>Array.isArray(rubric)&&rubric.length===3&&rubric.every(r=>Number.isFinite(r?.max))
 ?rubric.map(r=>r.max):DEFAULT_RUBRIC_MAX;
export function splitQuestionScore(total, rubric) {
 if (total === null || total === undefined || total === '') return [null, null, null];
 const n = Number(total);
 const maxima = rubricMaxima(rubric);
 const maxTotal = maxima.reduce((a, b) => a + b, 0);
 assert(Number.isFinite(n) && n >= 0 && n <= maxTotal && Math.abs(n * 4 - Math.round(n * 4)) < 1e-8, `Điểm phải từ 0 đến ${maxTotal}, bước điểm 0.25`);
 let rem = n;
 return maxima.map(m => {
  const part = Math.min(m, Math.max(0, Math.round(rem * 4) / 4));
  rem = Math.max(0, Math.round((rem - part) * 4) / 4);
  return part;
 });
}
export function scoreTotal(scores, rubric) {
 const maxima=rubricMaxima(rubric);
 assert(Array.isArray(scores) && scores.length===3,'Missing score criteria');
 scores.forEach((n,i)=>assert(n===null || (typeof n==='number' && Number.isFinite(n) && n>=0 && n<=maxima[i] && Math.abs(n*4-Math.round(n*4))<1e-8),'Scores must be in range, in increments of 0.25'));
 return scores.some(x=>x===null) ? null : scores.reduce((s,v)=>s+v,0);
}
/* Structural validation only: the fields the draw and the gradebook actually depend on.
 * Content completeness (key points, rubric detail, Vietnamese half, source reference) is
 * advisory — see assessmentQualityIssues() — and never rejects a loaded question. */
export function normalizeQuestionGroup(value){
 const v=String(value??'').trim().toUpperCase();
 return v==='A'||v==='B'?v:'ALL';
}
export function parseLectureIds(raw,maxLectures=courseTopics().length){
 const max=Math.max(1,Number(maxLectures)||1);
 if(Array.isArray(raw)){
  const nums=[...new Set(raw.map(n=>Number(n)).filter(n=>Number.isInteger(n)&&n>=1&&n<=max))];
  return nums.length?nums:[1];
 }
 const text=String(raw??'').trim();
 if(!text||/^(all|tất cả|tat ca|\*)$/i.test(text))return [1];
 const matches=text.match(/\d+/g)||[];
 const nums=[...new Set(matches.map(Number).filter(n=>Number.isInteger(n)&&n>=1&&n<=max))];
 return nums.length?nums:[1];
}
export function groupQuestionsBy(questions,mode='lecture',topics=courseTopics()){
 const list=Array.isArray(questions)?questions:[];
 if(mode==='all'){
  return [{key:'all',title:'Tất cả câu hỏi',subtitle:'Gộp chung toàn bộ ngân hàng theo môn học',items:list}];
 }
 if(mode==='topic'){
  const map=new Map();
  for(const q of list){
   const label=String(q.topic_vi||q.topic||'').trim()||'Chủ đề chung';
   if(!map.has(label))map.set(label,[]);
   map.get(label).push(q);
  }
  return [...map.entries()].sort((a,b)=>a[0].localeCompare(b[0],'vi')).map(([title,items])=>({key:`topic:${title}`,title,subtitle:`${items.length} câu hỏi`,items}));
 }
 if(mode==='group'){
  const buckets=[
   ['A','Nhóm A','Mã nhóm A từ nguồn cũ',list.filter(q=>normalizeQuestionGroup(q.question_group)==='A')],
   ['B','Nhóm B','Mã nhóm B từ nguồn cũ',list.filter(q=>normalizeQuestionGroup(q.question_group)==='B')],
   ['ALL','Câu hỏi chung','Không phân chia A/B',list.filter(q=>normalizeQuestionGroup(q.question_group)==='ALL')]
  ].filter(b=>b[3].length>0);
  return buckets.map(([key,title,subtitle,items])=>({key:`group:${key}`,title,subtitle,items}));
 }
 const byLec=new Map(),integrated=[];
 for(const q of list){
  const ids=Array.isArray(q.lecture_ids)?q.lecture_ids:[];
  if(q.integrated||ids.length>1){integrated.push(q);continue;}
  const lec=ids[0]||1;
  if(!byLec.has(lec))byLec.set(lec,[]);
  byLec.get(lec).push(q);
 }
 const groups=[...byLec.entries()].sort((a,b)=>a[0]-b[0]).map(([lec,items])=>{
  const topicName=topics[lec-1]||'';
  return {
   key:`lecture:${lec}`,
   lecture:lec,
   title:topicName&&topicName!=='Tất cả câu hỏi'?`Bài ${String(lec).padStart(2,'0')} · ${topicName}`:`Bài ${String(lec).padStart(2,'0')}`,
   subtitle:`${items.length} câu hỏi`,
   items
  };
 });
 if(integrated.length){
  groups.push({key:'lecture:integrated',lecture:0,title:'Tích hợp / Nhiều bài',subtitle:`${integrated.length} câu hỏi`,items:integrated});
 }
 return groups;
}
export function questionAnswers(q){
 if(!q||typeof q!=='object')return [];
 const viList=Array.isArray(q.expected_key_points_vi)?q.expected_key_points_vi.map(v=>String(v??'').trim()).filter(Boolean):[];
 const enList=Array.isArray(q.expected_key_points)?q.expected_key_points.map(v=>String(v??'').trim()).filter(Boolean):[];
 const items=[];
 const seen=new Set();
 const pushPair=(vi,en)=>{
  const v=String(vi??'').trim();
  const e=String(en??'').trim();
  if(!v&&!e)return;
  const dedupEn=(v&&e&&v===e)?'':e;
  const key=(v||dedupEn).toLowerCase();
  if(seen.has(key))return;
  seen.add(key);
  items.push({vi:v,en:dedupEn});
 };
 const maxLen=Math.max(viList.length,enList.length);
 if(maxLen>0){
  for(let i=0;i<maxLen;i++)pushPair(viList[i]||'',enList[i]||'');
 }else if(Array.isArray(q.rubric)&&q.rubric.length){
  for(const r of q.rubric)pushPair(r?.expected_vi||'',r?.expected||'');
 }
 return items;
}
export function validateQuestion(q, forApproval=false) {
 const errors=[]; const check=(b,m)=>{if(!b)errors.push(m);};
 if(!q || typeof q!=='object' || Array.isArray(q))return ['Question must be an object'];
 check(typeof q.id==='string' && !!q.id.trim(),'Missing id');
 check(typeof q.family_id==='string' && !!q.family_id.trim(),'Missing family_id');
 check(Array.isArray(q.lecture_ids)&&q.lecture_ids.length>0&&q.lecture_ids.every(n=>Number.isInteger(n)&&n>=1&&n<=courseTopics().length),`lecture_ids must be numbers 1-${courseTopics().length}`);
 check(['A','B','ALL',''].includes(q.question_group??'ALL'),'question_group must be A, B, or ALL');
 check(['standard','stretch'].includes(q.difficulty_band),'difficulty_band must be standard or stretch');
 check(['DRAFT','APPROVED','ARCHIVED'].includes(q.review_status),'Invalid review_status');
 check(Number.isInteger(q.version)&&q.version>=1,'Invalid question version');
 check(typeof q.prompt_en==='string','prompt_en must be text');
 check(Number.isFinite(q.time_limit_seconds)&&q.time_limit_seconds>=30&&q.time_limit_seconds<=900,'time_limit_seconds must be 30-900');
 if(forApproval)check((typeof q.prompt_en==='string'&&q.prompt_en.trim().length>=6)||(typeof q.prompt_vi==='string'&&q.prompt_vi.trim().length>=6),'An oral question is required');
 // A rubric is optional. When one is present it must be the 2/2/1 shape the grader uses,
 // because scoring reads its maxima; a question with no rubric is graded out of the
 // default 2/2/1 and still draws.
 if(Array.isArray(q.rubric)&&q.rubric.length)
  check(q.rubric.length===3&&q.rubric.every((r,i)=>r&&typeof r.expected==='string'&&r.max===[2,2,1][i]),'Rubric must contain the 2/2/1 criteria');
 check(q.max_score===5,'max_score must be 5');
 for(const key of ['prompt_vi','context','context_vi','optional_sql','optional_follow_up','optional_follow_up_vi','response_instructions','response_instructions_vi','topic','topic_vi','learning_objective'])
  check(q[key]===undefined || q[key]===null || typeof q[key]==='string',key+' must be text');
 for(const key of ['expected_key_points','expected_key_points_vi','acceptable_alternatives','common_misconceptions'])
  check(q[key]===undefined || (Array.isArray(q[key])&&q[key].every(v=>typeof v==='string')),key+' must be a text array');
 // Vietnamese rubric text is optional and may be provided with or without English equivalents.
 if(Array.isArray(q.rubric))check(q.rubric.every(r=>r?.expected_vi===undefined||r?.expected_vi===null||typeof r.expected_vi==='string'),'rubric expected_vi must be text');
 check(Array.isArray(q.source_refs)&&q.source_refs.every(v=>typeof v==='string'||(v&&typeof v==='object'&&typeof v.file==='string'&&typeof v.location==='string')),'source_refs must contain text or file/location references');
 if(q.table)check(Array.isArray(q.table.headers)&&Array.isArray(q.table.rows)&&q.table.rows.every(r=>Array.isArray(r)&&r.length===q.table.headers.length&&r.every(v=>v===null||['string','number','boolean'].includes(typeof v))),'table must have headers and equal-width primitive rows');
 if(q.reference_mcq)check(typeof q.reference_mcq.question==='string'&&Array.isArray(q.reference_mcq.answers)&&q.reference_mcq.answers.every(a=>typeof a==='string')&&typeof q.reference_mcq.correct==='string','Invalid MCQ reference');
 if(q.diagram)check(Array.isArray(q.diagram.nodes)&&q.diagram.nodes.every(n=>typeof n==='string'),'diagram.nodes must be text');
 check(typeof q.integrated==='boolean','integrated must be boolean');
 if(forApproval){check(!q.conversion_required,'Convert MCQ into an oral question before approval');check(q.source_refs?.length>0,'Review source references before approval');}
 return errors;
}
/* A loaded question is drawable. The only filters left are the exam's own scope
 * (lectures, difficulty, integrated) and the one structural fact the draw depends on:
 * a question must declare at least one lecture to be placed in the exam. Approval status
 * and automatic validation are deliberately NOT filters — loading a question is the
 * acceptance. */
export function eligible(bank, exam) {
 return bank.filter(q=>q.review_status!=='ARCHIVED'&&!q.conversion_required
  &&Array.isArray(q.lecture_ids)&&q.lecture_ids.length>0&&q.lecture_ids.every(l=>exam.lectures.includes(l))
  &&(exam.integrated||!q.integrated)&&exam.difficulty.includes(q.difficulty_band));
}
export function usedAssignments(attempts, examId) {
 return attempts.filter(a=>a.exam_id===examId).flatMap(a=>a.assignments??[]);
}
/* Family-uniform draw. The unit of randomness is the FAMILY, not the pair: a family with
   several members must not be several times as likely as a singleton. Selection is
   two-stage — (1) keep the families that can still form a valid A/B pair, (2) drop the
   ones whose cheapest pair is not the cheapest overall (the min-cost tie-break is
   preserved), then pick one family uniformly, (3) pick a member uniformly inside it.
   A pair is always drawn from two *different* families, so the candidate set is the set of
   admissible A/B family combinations; each combination is one family-level option. */
function buildPairOptions(avail,exam,uses,counts,requireAB){
 const byFamily=new Map();
 for(const q of avail){
  if(!byFamily.has(q.family_id))byFamily.set(q.family_id,{A:[],B:[],ALL:[]});
  const g=normalizeQuestionGroup(q.question_group);
  byFamily.get(q.family_id)[g].push(q);
 }
 const familyIds=[...byFamily.keys()];
 let best=null, options=[];
 for(let i=0;i<familyIds.length;i++)for(let j=i+1;j<familyIds.length;j++){
  const fa=byFamily.get(familyIds[i]), fb=byFamily.get(familyIds[j]);
  let local=null, pairs=[];
  const consider=(a,b)=>{
   if(!a||!b)return;
   if(!exam.allow_same_lecture && a.lecture_ids.some(l=>b.lecture_ids.includes(l)))return;
   const reuse=(uses.get(a.family_id)||0)+(uses.get(b.family_id)||0);
   const balance=[...a.lecture_ids,...b.lecture_ids].reduce((s,l)=>s+(counts.get(l)||0),0);
   const cost=[reuse,balance];
   if(!local || cost[0]<local[0] || (cost[0]===local[0]&&cost[1]<local[1])){local=cost;pairs=[[a,b]];}
   else if(cost[0]===local[0]&&cost[1]===local[1])pairs.push([a,b]);
  };
  if(requireAB){
   for(const a of fa.A) for(const b of fb.B) consider(a,b);
   for(const a of fb.A) for(const b of fa.B) consider(a,b);
  }else{
   const ma=[...fa.A,...fa.B,...fa.ALL], mb=[...fb.A,...fb.B,...fb.ALL];
   for(const a of ma) for(const b of mb) consider(a,b);
  }
  if(!pairs.length)continue;
  if(!best)best=local;
  if(local[0]<best[0] || (local[0]===best[0]&&local[1]<best[1])){best=local;options=[pairs];}
  else if(local[0]===best[0]&&local[1]===best[1])options.push(pairs);
 }
 return options.filter(list=>Array.isArray(list)&&list.length>0);
}
export function choosePair(bank, exam, attempts=[], index=randomIndex) {
 const all=eligible(bank,exam), used=usedAssignments(attempts,exam.id);
 const counts=new Map(), uses=new Map();
 used.forEach(x=>{uses.set(x.snapshot.family_id,(uses.get(x.snapshot.family_id)||0)+1);x.snapshot.lecture_ids.forEach(l=>counts.set(l,(counts.get(l)||0)+1));});
 const avail=all.filter(q=>exam.allow_reuse || !uses.has(q.family_id));
 const mode=exam.pair_mode||'auto';
 let usable=[];
 if(mode==='ab'){
  usable=buildPairOptions(avail,exam,uses,counts,true);
 }else if(mode==='any'){
  usable=buildPairOptions(avail,exam,uses,counts,false);
 }else{
  const hasA=avail.some(q=>normalizeQuestionGroup(q.question_group)==='A');
  const hasB=avail.some(q=>normalizeQuestionGroup(q.question_group)==='B');
  const hasAll=avail.some(q=>normalizeQuestionGroup(q.question_group)==='ALL');
  if(hasA&&hasB&&!hasAll)usable=buildPairOptions(avail,exam,uses,counts,true);
  if(!usable.length)usable=buildPairOptions(avail,exam,uses,counts,false);
 }
 assert(usable.length,'Không đủ cặp câu hợp lệ. Hãy thêm câu hỏi, mở rộng phạm vi bài học hoặc bật cho phép lặp / cùng bài.');
 const chosen=usable[index(usable.length)];
 const pair=chosen[index(chosen.length)];
 assert(Array.isArray(pair)&&pair.length===2,'Không đủ cặp câu hợp lệ.');
 return pair.map(clone);
}
/* Capacity of one exam: how many more students are guaranteed a fresh pair.
   Without reuse a draw consumes a WHOLE family (choosePair excludes every used family), so
   the seats are families — a family holding both an A and a B cannot serve two different
   students — and the greedy family pairing is a guaranteed lower bound, never optimistic.
   With reuse allowed nothing is consumed, so the count stays on questions as before. */
function guaranteedFamilyPairs(avail, exam, needAB){
 const slots=new Map();
 for(const q of avail){
  let s=slots.get(q.family_id);
  if(!s)slots.set(q.family_id,s={A:[],B:[],any:[]});
  const g=normalizeQuestionGroup(q.question_group);
  (g==='A'?s.A:g==='B'?s.B:s.any).push(q);
  s.any.push(q);
 }
 const fits=(x,y)=>exam.allow_same_lecture||!x.lecture_ids.some(l=>y.lecture_ids.includes(l));
 const pairs=(s,t)=>needAB
  ?(s.A.some(a=>t.B.some(b=>fits(a,b)))||t.A.some(a=>s.B.some(b=>fits(a,b))))
  :s.any.some(a=>t.any.some(b=>fits(a,b)));
 const fams=[...slots.keys()],taken=new Set();
 let pairsCount=0;
 for(const f of fams){
  if(taken.has(f))continue;
  for(const g of fams){
   if(g===f||taken.has(g))continue;
   if(pairs(slots.get(f),slots.get(g))){taken.add(f);taken.add(g);pairsCount++;break;}
  }
 }
 return pairsCount;
}
function reusableQuestionPairs(avail, exam, useAB){
 let pairs=0;
 if(useAB){
  const A=avail.filter(q=>normalizeQuestionGroup(q.question_group)==='A'), B=avail.filter(q=>normalizeQuestionGroup(q.question_group)==='B');
  const edges=new Map(A.map(a=>[a.id,B.filter(b=>b.family_id!==a.family_id&&(exam.allow_same_lecture||!a.lecture_ids.some(l=>b.lecture_ids.includes(l))))]));
  const matchB=new Map(), matchA=new Map();
  const augment=(aId,seen)=>{
   for(const b of edges.get(aId)||[]){
    if(seen.has(b.id))continue;seen.add(b.id);
    const holder=matchB.get(b.id);
    if(holder===undefined || augment(holder,seen)){matchB.set(b.id,aId);matchA.set(aId,b.id);return true;}
   }
   return false;
  };
  for(const a of A)if(augment(a.id,new Set()))pairs++;
 }
 if(!useAB||(exam.pair_mode==='auto'&&pairs===0)){
  // Reuse mode consumes nothing, so the seats are questions: greedy first-fit over
  // distinct-family question pairs, a guaranteed lower bound of the distinct seating.
  const taken=new Set();
  for(let i=0;i<avail.length;i++){
   if(taken.has(i))continue;
   for(let j=i+1;j<avail.length;j++){
    if(taken.has(j)||avail[i].family_id===avail[j].family_id)continue;
    if(exam.allow_same_lecture||!avail[i].lecture_ids.some(l=>avail[j].lecture_ids.includes(l))){
     taken.add(i);taken.add(j);pairs++;break;
    }
   }
  }
 }
 return pairs;
}
export function capacity(bank, exam, attempts=[]) {
 const candidates=eligible(bank,exam);
 const used=new Set(usedAssignments(attempts,exam.id).map(a=>a.snapshot.family_id));
 const avail=exam.allow_reuse?candidates:candidates.filter(q=>!used.has(q.family_id));
 const countA=candidates.filter(q=>normalizeQuestionGroup(q.question_group)==='A').length;
 const countB=candidates.filter(q=>normalizeQuestionGroup(q.question_group)==='B').length;
 const countAll=candidates.filter(q=>normalizeQuestionGroup(q.question_group)==='ALL').length;
 const mode=exam.pair_mode||'auto';
 const useAB=mode==='ab'||(mode==='auto'&&countA>0&&countB>0&&countAll===0);
 let guaranteedPairs;
 if(exam.allow_reuse){
  guaranteedPairs=reusableQuestionPairs(avail,exam,useAB);
 }else{
  guaranteedPairs=useAB?guaranteedFamilyPairs(avail,exam,true):0;
  if(!useAB||(mode==='auto'&&guaranteedPairs===0))guaranteedPairs=guaranteedFamilyPairs(avail,exam,false);
 }
 return {
  approved:candidates.length,
  A:countA,
  B:countB,
  ALL:countAll,
  families:new Set(candidates.map(q=>q.family_id)).size,
  unusedFamilies:new Set(candidates.filter(q=>!used.has(q.family_id)).map(q=>q.family_id)).size,
  guaranteedPairs,
  mode:useAB&&!(mode==='auto'&&countAll>0)?'ab':'any'
 };
}
export function event(state, type, details, actor=state.settings.examiner) {
 state.audit.push({id:uid('ev'),at:now(),actor:actor||'Instructor',type,details:clone(details)});
}
export function validateExam(e) {
 assert(e.name?.trim(),'Exam name required');assert(e.class_name?.trim(),'Class required');
 assert(Array.isArray(e.lectures)&&e.lectures.length>0&&e.lectures.every(x=>Number.isInteger(x)&&x>=1&&x<=courseTopics().length),'Select lecture scope');
 assert(e.lectures.length>1 || e.allow_same_lecture,'One-lecture scope requires explicit same-lecture confirmation');
 assert(Array.isArray(e.difficulty)&&e.difficulty.length>0&&e.difficulty.every(x=>['standard','stretch'].includes(x)),'Difficulty required');
 assert(Number.isInteger(e.time_limit_seconds)&&e.time_limit_seconds>=30&&e.time_limit_seconds<=900,'Time must be 30-900 seconds');
}
export function createAttempt(state, examId, studentId, retakeReason='') {
 const exam=state.exams.find(e=>e.id===examId), student=state.students.find(s=>s.student_id===studentId);
 assert(exam&&student,'Exam/student not found');validateExam(exam);
 assert(student.class_name===exam.class_name,'Student is not in the selected class');
 const prev=state.attempts.filter(a=>a.exam_id===examId&&a.student_id===studentId);
 if(!retakeReason && prev.length)return prev.sort((a,b)=>b.attempt_no-a.attempt_no)[0];
 if(retakeReason)assert(prev.length && prev.every(a=>['COMPLETED','ABSENT'].includes(a.status)),'Finish the previous attempt before a retake');
 const at={id:uid('attempt'),exam_id:examId,student_id:studentId,student_snapshot:clone(student),exam_snapshot:clone(exam),attempt_no:prev.length+1,retake_reason:retakeReason,status:'PENDING',assignments:[],visible_slot:1,notes:'',revision:0,created_at:now(),updated_at:now()};
 state.attempts.push(at);event(state,'ATTEMPT_CREATED',{attempt_id:at.id,student_id:studentId,retake_reason:retakeReason});return at;
}
export function assignment(q,slot,seconds) {return {id:uid('assign'),slot,snapshot:clone(q),active:true,assigned_at:now(),exposed_at:slot===1?now():null,scores:[null,null,null],feedback:'',timer:{remaining:seconds,end_at:null}};}
export function drawPair(state, attemptId) {
 const a=state.attempts.find(x=>x.id===attemptId);assert(a,'Attempt not found');
 if(a.assignments.length)return a; // idempotence under concurrent clicks/tabs
 assert(a.status==='PENDING','This attempt cannot draw questions');
 const e=state.exams.find(x=>x.id===a.exam_id);assert(e,'Exam not found');
 // Atomic: resolve the pair BEFORE touching the attempt. If no valid pair exists this
 // throws and the attempt is left exactly as it was — never a PENDING orphan with a
 // half-written snapshot, and never an audit entry for a draw that did not happen.
 const pair=choosePair(qualityBank(state),e,state.attempts);
 const assignments=pair.map((q,i)=>assignment(q,i+1,e.time_limit_seconds));
 a.exam_snapshot=clone(e);a.assignments=assignments;a.status='IN_PROGRESS';a.revision++;a.updated_at=now();
 event(state,'PAIR_LOCKED',{attempt_id:a.id,ids:pair.map(q=>q.id),versions:pair.map(q=>q.version)});return a;
}
export function activeAssignments(a){return a.assignments.filter(x=>x.active).sort((a,b)=>a.slot-b.slot);}
export function revealSecond(state,id){
 const a=state.attempts.find(x=>x.id===id);assert(a&&['IN_PROGRESS','READY'].includes(a.status),'Attempt is not in progress');
 const [one,two]=activeAssignments(a);assert(one&&two,'Pair not drawn');
 if(!two.exposed_at){one.timer={remaining:timerSeconds(one.timer),end_at:null};two.exposed_at=now();a.visible_slot=2;a.revision++;event(state,'QUESTION_REVEALED',{attempt_id:id,assignment_id:two.id,slot:2});}else{a.visible_slot=2;a.revision++;}return a;
}
export function saveGrade(state,id,assignmentId,scores,feedback,expectedRevision,reason='') {
 const a=state.attempts.find(x=>x.id===id);assert(a,'Attempt not found');
 assert(a.revision===expectedRevision,'This attempt changed in another tab. Reload the latest record before saving.');
 assert(['IN_PROGRESS','PAUSED','READY','COMPLETED'].includes(a.status),'Attempt is not gradeable');
 const x=a.assignments.find(x=>x.id===assignmentId&&x.active);assert(x&&x.exposed_at,'Question not revealed');
 scoreTotal(scores,x.snapshot.rubric);
 if(a.status==='COMPLETED'){assert(reason.trim(),'A reason is required to amend a final grade');assert(!scores.includes(null),'Final scores cannot be cleared');}
 const before={scores:clone(x.scores),feedback:x.feedback};x.scores=clone(scores);x.feedback=feedback;
 a.updated_at=now();a.revision++;
 if(a.status!=='COMPLETED')a.status=activeAssignments(a).every(y=>y.exposed_at&&scoreTotal(y.scores,y.snapshot.rubric)!==null)?'READY':'IN_PROGRESS';
 event(state,a.status==='COMPLETED'?'GRADE_AMENDED':'GRADE_SAVED',{attempt_id:id,assignment_id:assignmentId,before,after:{scores,feedback},reason});return a;
}
export function completeAttempt(state,id){
 const a=state.attempts.find(x=>x.id===id);assert(a,'Attempt not found');if(a.status==='COMPLETED')return a;
 const xs=activeAssignments(a);assert(xs.length===2&&xs.every(x=>x.exposed_at&&scoreTotal(x.scores,x.snapshot.rubric)!==null),'Both questions must be revealed and fully graded');
 xs.forEach(x=>{x.timer={remaining:timerSeconds(x.timer),end_at:null};});
 a.status='COMPLETED';a.completed_at=now();a.updated_at=now();a.revision++;
 event(state,'ATTEMPT_COMPLETED',{attempt_id:id,total:xs.reduce((n,x)=>n+scoreTotal(x.scores,x.snapshot.rubric),0)});return a;
}
export function timerSeconds(t,at=Date.now()){return t.end_at===null ? t.remaining : Math.max(0,Math.ceil((t.end_at-at)/1000));}
export function timerAction(state,id,assignId,action) {
 const a=state.attempts.find(x=>x.id===id);assert(a&&!['COMPLETED','ABSENT'].includes(a.status),'Timer is locked');
 const x=a.assignments.find(x=>x.id===assignId&&x.active&&x.exposed_at);assert(x,'Question not available');
 if(action==='start'){assert(timerSeconds(x.timer)>0,'Time has expired');if(x.timer.end_at===null)x.timer.end_at=Date.now()+x.timer.remaining*1000;}
 else if(action==='pause')x.timer={remaining:timerSeconds(x.timer),end_at:null};
 a.revision++;return a;
}
export function replaceQuestion(state,id,slot,reason){
 assert(reason?.trim(),'Replacement reason required');const a=state.attempts.find(x=>x.id===id);
 assert(a&&['IN_PROGRESS','PAUSED','READY'].includes(a.status),'Attempt cannot replace a question');
 const e=state.exams.find(x=>x.id===a.exam_id), active=activeAssignments(a),old=active.find(x=>x.slot===slot),other=active.find(x=>x.slot!==slot);
 assert(old&&old.exposed_at,'Only a revealed question can be replaced');
 const used=usedAssignments(state.attempts,e.id), families=new Set(used.map(x=>x.snapshot.family_id));
 let pool=eligible(qualityBank(state),e).filter(q=>{
  if(q.family_id===other.snapshot.family_id||q.family_id===old.snapshot.family_id)return false;
  if(!e.allow_reuse&&families.has(q.family_id))return false;
  if(!e.allow_same_lecture&&q.lecture_ids.some(l=>other.snapshot.lecture_ids.includes(l)))return false;
  if(e.pair_mode==='ab')return normalizeQuestionGroup(q.question_group)===normalizeQuestionGroup(old.snapshot.question_group);
  return true;
 });
 assert(pool.length,'Không còn câu hỏi thay thế phù hợp.');
 const min=Math.min(...pool.map(q=>used.filter(x=>x.snapshot.family_id===q.family_id).length));pool=pool.filter(q=>used.filter(x=>x.snapshot.family_id===q.family_id).length===min);
 const q=pool[randomIndex(pool.length)];old.active=false;old.replaced_at=now();old.replacement_reason=reason;
 const next=assignment(q,slot,e.time_limit_seconds);next.exposed_at=now();a.assignments.push(next);a.status='IN_PROGRESS';a.visible_slot=slot;a.revision++;
 event(state,'QUESTION_REPLACED',{attempt_id:id,old:old.snapshot.id,new:q.id,reason});return a;
}
export function publicProjection(attempt, lang='en') {
 if(!attempt || ['PENDING','ABSENT','COMPLETED'].includes(attempt.status))return {type:'waiting'};
 const x=activeAssignments(attempt).find(x=>x.slot===attempt.visible_slot&&x.exposed_at);
 if(!x)return {type:'waiting'};
 const s=x.snapshot, vi=lang==='vi';
 // Both languages travel to the projector; the projector decides how to stack them.
 // Still whitelisted: no rubric, key points, misconceptions or answers ever leave here.
 return {
  type:'question',
  slot:x.slot,
  question_id:s.id,
  lecture_ids:s.lecture_ids,
  source_bank:s.source_bank||'',
  question_group:s.question_group||'',
  difficulty_label:s.difficulty_label||'',
  question_form:s.question_form||'',
  topic_vi:s.topic_vi||s.topic||'',
  integrated:!!s.integrated,
  // Explicit V4 student-visible structure, whitelisted; NEVER rubric/solutions.
  title_en:s.title_en||'',
  title_vi:s.title_vi||'',
  case_intro_en:s.case_intro_en||'',
  case_intro_vi:s.case_intro_vi||'',
  task_en:s.task_en||'',
  task_vi:s.task_vi||'',
  tables:s.tables||[],
  glossary:s.glossary||[],
  // Display order for the projector: Vietnamese first, English as the source line.
  prompt:vi&&s.prompt_vi?s.prompt_vi:s.prompt_en,
  prompt_en:s.prompt_en||'',
  prompt_vi:s.prompt_vi||'',
  context:s.context||'',
  context_vi:s.context_vi||'',
  instructions:s.response_instructions||'',
  instructions_vi:s.response_instructions_vi||'',
  table:s.table||null,
  sql:s.optional_sql||'',
  diagram:s.diagram||null,
  time:clone(x.timer),
  paused:attempt.status==='PAUSED',
  // Context for the projection screen. The student's name is already on the
  // instructor's own screen and on the exam card, so showing it here is intended.
  student_name:attempt.student_snapshot?.full_name||'',
  student_id:attempt.student_snapshot?.student_id||'',
  attempt_no:attempt.attempt_no||1,
  total_slots:activeAssignments(attempt).length,
 };
}
export function questionToRow(q){return [q.id,q.family_id,q.lecture_ids.join(';'),q.question_group,q.difficulty_band,q.prompt_en,q.prompt_vi||'',q.context||'',JSON.stringify(q.expected_key_points),JSON.stringify(q.rubric),JSON.stringify(q.source_refs),q.time_limit_seconds,q.integrated?'true':'false',JSON.stringify(q),q.context_vi||'',q.response_instructions||'',q.response_instructions_vi||'',q.optional_follow_up||'',q.optional_follow_up_vi||'',JSON.stringify(q.expected_key_points_vi||[]),q.title_en||'',q.title_vi||'',q.case_intro_en||'',q.case_intro_vi||'',q.task_en||'',q.task_vi||'',JSON.stringify(q.tables||[]),JSON.stringify(q.glossary||[])];}
export const QUESTION_HEADERS=['id','family_id','lecture_ids','question_group','difficulty_band','prompt_en','prompt_vi','context','expected_key_points_json','rubric_json','source_refs_json','time_limit_seconds','integrated','full_question_json','context_vi','response_instructions','response_instructions_vi','optional_follow_up','optional_follow_up_vi','expected_key_points_vi_json','title_en','title_vi','case_intro_en','case_intro_vi','task_en','task_vi','tables_json','glossary_json'];
export function blankQuestion(){return {id:uid('Q'),version:1,family_id:uid('F'),lecture_ids:[1],topic:'',topic_vi:'',learning_objective:'',question_group:'ALL',difficulty_band:'standard',prompt_en:'',prompt_vi:'',context:'',context_vi:'',response_instructions:'',response_instructions_vi:'',expected_key_points:[],expected_key_points_vi:[],acceptable_alternatives:['Equivalent correct reasoning with explicit assumptions is acceptable.'],common_misconceptions:[],optional_follow_up:'Can you explain your reasoning with one example?',optional_follow_up_vi:'',rubric:[{label:'Accuracy',max:2,expected:'',expected_vi:''},{label:'Reasoning',max:2,expected:'',expected_vi:''},{label:'Example / verification',max:1,expected:'',expected_vi:''}],max_score:5,time_limit_seconds:120,source_refs:[],review_status:'DRAFT',integrated:false,created_at:now(),updated_at:now()};}
export function parseBank(text,filename){
 let qs=[];
 if(filename.toLowerCase().endsWith('.json')) {const obj=JSON.parse(text);qs=Array.isArray(obj)?obj:obj.questions;assert(Array.isArray(qs),'JSON must contain a questions array');}
 else return parseBankRows(parseCSV(text),filename);
 const errors=[],ids=new Set();
 qs=qs.map((raw,i)=>{
  const q=(raw&&typeof raw==='object'&&!Array.isArray(raw))?{...raw}:raw;
  if(q&&typeof q==='object'&&!Array.isArray(q)){
   const hasPrompt=(typeof q.prompt_vi==='string'&&q.prompt_vi.trim().length>0)||(typeof q.prompt_en==='string'&&q.prompt_en.trim().length>0);
   if(hasPrompt){
    if(typeof q.id!=='string'||!q.id.trim())q.id=`IMP-${crypto.randomUUID()}`;
    if(typeof q.family_id!=='string'||!q.family_id.trim())q.family_id=`F-${q.id}`;
    if(!Array.isArray(q.lecture_ids)||!q.lecture_ids.length)q.lecture_ids=[1];
    q.question_group=normalizeQuestionGroup(q.question_group||'ALL');
    q.difficulty_band=q.difficulty_band==='stretch'?'stretch':'standard';
    if(typeof q.prompt_en!=='string'||!q.prompt_en.trim())q.prompt_en=q.prompt_vi||'';
    if(!Array.isArray(q.expected_key_points))q.expected_key_points=typeof q.expected_answer==='string'&&q.expected_answer.trim()?[q.expected_answer.trim()]:[];
    if(!Array.isArray(q.expected_key_points_vi))q.expected_key_points_vi=typeof q.expected_answer_vi==='string'&&q.expected_answer_vi.trim()?[q.expected_answer_vi.trim()]:[];
    if(!Number.isFinite(q.time_limit_seconds))q.time_limit_seconds=120;
    if(q.max_score===undefined)q.max_score=5;
    if(typeof q.integrated!=='boolean')q.integrated=false;
    if(!Array.isArray(q.source_refs))q.source_refs=[{file:filename||'import.json',location:`Item ${i+1}`}];
   }
   q.review_status='DRAFT';
   q.version=Number(q.version)||1;
   q.updated_at=now();
  }
  validateQuestion(q).forEach(e=>errors.push(`Row ${i+1}: ${e}`));
  if(q&&typeof q==='object'){if(ids.has(q.id))errors.push(`Row ${i+1}: duplicate id ${q.id}`);ids.add(q.id);}
  return q;
 });
 assert(qs.length>0,'Import contains no questions');return {questions:qs,errors};
}
const foldHeader=s=>String(s??'').replace(/^\uFEFF/,'').normalize('NFKC').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/gi,'d').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const SAFE_JSON_PARSE=(raw,fallback)=>{if(!raw)return fallback;try{return JSON.parse(raw);}catch{return fallback;}};
const BANK_HEADER_ALIASES={
 id:['id','ma','ma cau','ma cau hoi','question id','qid'],
 family_id:['family id','family','ma nhom','nhom goc'],
 lecture_ids:['lecture ids','lecture','lesson','bai','bai hoc','chuong','so bai'],
 question_group:['question group','group','nhom','nhom cau hoi','phan'],
 difficulty_band:['difficulty band','difficulty','muc do','do kho','level'],
 topic_vi:['chu de','topic vi','chu de bai','linh vuc','category','muc'],
 topic:['topic','topic en'],
 topic_order:['stt chu de','stt','thu tu','so thu tu','order','index','no'],
 prompt_vi:['cau hoi','cau hoi vi','noi dung','noi dung cau hoi','de bai','prompt vi','question vi','ten cau hoi'],
 prompt_en:['prompt en','question en','prompt','question','cau hoi en','cau hoi tieng anh'],
 context_vi:['context vi','tinh huong','ngu canh','boi canh'],
 context:['context','context en','scenario'],
 response_instructions_vi:['response instructions vi','huong dan tra loi','cach tra loi','yeu cau'],
 response_instructions:['response instructions','instructions'],
 optional_follow_up_vi:['optional follow up vi','cau hoi phu','goi y hoi phu'],
 optional_follow_up:['optional follow up','follow up'],
 expected_answer_vi:['dap an ky vong','dap an','dap an goi y','goi y tra loi','y chinh','noi dung tra loi','expected answer vi','answer vi'],
 expected_answer_en:['expected answer','expected answer en','answer','sample answer','model answer','key answer'],
 expected_key_points_json:['expected key points json','expected key points','key points'],
 expected_key_points_vi_json:['expected key points vi json','expected key points vi','y chinh vi'],
 rubric_json:['rubric json','rubric'],
 source_refs_json:['source refs json','source refs','nguon','source'],
 time_limit_seconds:['time limit seconds','time limit','thoi gian','giay','seconds','duration'],
 integrated:['integrated','tich hop'],
 full_question_json:['full question json'],
 title_en:['title en'],title_vi:['title vi','tieu de'],
 case_intro_en:['case intro en'],case_intro_vi:['case intro vi'],
 task_en:['task en'],task_vi:['task vi'],
 tables_json:['tables json'],glossary_json:['glossary json']
};
function findHeaderIndex(headers,field){
 const exact=headers.indexOf(field);
 if(exact>=0)return exact;
 const folded=headers.map(foldHeader);
 const aliases=BANK_HEADER_ALIASES[field]||[foldHeader(field)];
 for(const a of aliases){
  const idx=folded.indexOf(a);
  if(idx>=0)return idx;
 }
 return -1;
}
function isQuestionHeaderRow(row){
 const folded=row.map(foldHeader);
 if(folded.includes('question text'))return true;
 if(row.includes('id')||folded.includes('id'))return true;
 const promptAliases=[...BANK_HEADER_ALIASES.prompt_vi,...BANK_HEADER_ALIASES.prompt_en];
 return folded.some(c=>promptAliases.includes(c));
}
function parseDifficulty(raw){
 const v=foldHeader(raw);
 return /^(stretch|hard|advanced|kho|nang cao|van dung cao|cao)$/.test(v)?'stretch':'standard';
}
function parseKeyPointsField(raw,fallbackText=''){
 const s=String(raw??'').trim();
 if(s){
  if(s.startsWith('[')){
   const parsed=SAFE_JSON_PARSE(s,null);
   if(Array.isArray(parsed))return parsed.map(x=>String(x??'').trim()).filter(Boolean);
  }
  return [s];
 }
 const fb=String(fallbackText??'').trim();
 return fb?[fb]:[];
}
/** Accept a spreadsheet or CSV table using either exported template columns, Blooket format, or simple Vietnamese/English headers. */
export function parseBankRows(rows,filename=''){
 assert(Array.isArray(rows)&&rows.length>0,'Bảng câu hỏi trống');
 const headerAt=rows.findIndex(isQuestionHeaderRow);
 assert(headerAt>=0,'Question header not found');
 const headers=rows[headerAt], norm=headers.map(normalize);
 const blo=norm.includes('question text');
 const idxMap={};
 for(const k of Object.keys(BANK_HEADER_ALIASES))idxMap[k]=findHeaderIndex(headers,k);
 const hasExactKey=key=>headers.includes(key);
 const qs=rows.slice(headerAt+1).filter(r=>Array.isArray(r)&&r.some(v=>String(v??'').trim()!=='')).map((r,i)=>{
  const rawCell=key=>{const idx=idxMap[key]??headers.indexOf(key);return idx>=0?r[idx]:undefined;};
  const at=key=>String(rawCell(key)??'');
  const trim=key=>at(key).trim();
  if(blo){const b=blankQuestion(),p=String(r[norm.indexOf('question text')]??'');
   return {...b,id:`BLK-${crypto.randomUUID()}`,topic:'Blooket reference',prompt_en:'',conversion_required:true,reference_mcq:{question:p,answers:r.slice(2,6).map(x=>String(x??'')),correct:String(r[r.length-1]??'')},source_refs:[{file:filename,location:`CSV data row ${i+1}`}],context:'Convert this multiple-choice reference into an oral question before approval.'};}
  if(trim('full_question_json')){
   const q=JSON.parse(trim('full_question_json'));
   const fields=['title_en','title_vi','case_intro_en','case_intro_vi','task_en','task_vi'];
   let rewritten=false;
   for(const key of fields){
    if(hasExactKey(key)&&trim(key)&&trim(key)!==String(q[key]||'')){
     q[key]=trim(key);if(key.startsWith('case_intro')||key.startsWith('task_'))rewritten=true;
    }
   }
   if(hasExactKey('tables_json')&&trim('tables_json'))q.tables=JSON.parse(trim('tables_json'));
   if(hasExactKey('glossary_json')&&trim('glossary_json'))q.glossary=JSON.parse(trim('glossary_json'));
   if(rewritten&&q.case_intro_en&&q.task_en&&q.case_intro_vi&&q.task_vi){
    q.prompt_en=q.case_intro_en+'\n\n'+q.task_en;
    q.prompt_vi=q.case_intro_vi+'\n\n'+q.task_vi;
   }
   return q;
  }
  const b=blankQuestion();
  const promptViRaw=trim('prompt_vi');
  const promptEnRaw=trim('prompt_en');
  const promptVi=promptViRaw;
  // Populate prompt_en with prompt_vi when a Vietnamese-only CSV is imported so every view and validation check works seamlessly.
  const promptEn=promptEnRaw||promptViRaw;
  const topicVi=trim('topic_vi');
  const topicEn=trim('topic');
  const topicOrder=trim('topic_order');
  const kpEn=parseKeyPointsField(trim('expected_key_points_json'),trim('expected_answer_en'));
  const kpVi=parseKeyPointsField(trim('expected_key_points_vi_json'),trim('expected_answer_vi'));
  const finalKpEn=kpEn.length?kpEn:kpVi;
  const finalKpVi=kpVi.length?kpVi:(kpEn.length&&promptViRaw&&!promptEnRaw?kpEn:[]);
  const rawRubric=SAFE_JSON_PARSE(trim('rubric_json'),[]);
  const rubric=Array.isArray(rawRubric)?rawRubric:[];
  const rawSources=SAFE_JSON_PARSE(trim('source_refs_json'),null);
  const defaultRef={file:filename||'import.csv',location:`Dòng ${headerAt+i+2}${topicOrder?` · STT ${topicOrder}`:''}`};
  const sourceRefs=Array.isArray(rawSources)&&rawSources.length?rawSources:(trim('source_refs_json')?[{file:filename||'import.csv',location:trim('source_refs_json')}]:[defaultRef]);
  const rawTime=Number(trim('time_limit_seconds'));
  const timeLimit=Number.isFinite(rawTime)&&rawTime>=30&&rawTime<=900?Math.round(rawTime):120;
  const idVal=trim('id')||`IMP-${crypto.randomUUID()}`;
  return {
   ...b,
   id:idVal,
   family_id:trim('family_id')||`F-${idVal}`,
   lecture_ids:trim('lecture_ids')?parseLectureIds(trim('lecture_ids')):b.lecture_ids,
   question_group:normalizeQuestionGroup(trim('question_group')||b.question_group),
   difficulty_band:trim('difficulty_band')?parseDifficulty(trim('difficulty_band')):'standard',
   topic:topicEn||topicVi,
   topic_vi:topicVi||topicEn,
   prompt_en:promptEn,
   prompt_vi:promptVi,
   context:trim('context'),
   context_vi:trim('context_vi'),
   response_instructions:trim('response_instructions'),
   response_instructions_vi:trim('response_instructions_vi'),
   optional_follow_up:trim('optional_follow_up'),
   optional_follow_up_vi:trim('optional_follow_up_vi'),
   expected_key_points:finalKpEn,
   expected_key_points_vi:finalKpVi,
   rubric,
   source_refs:sourceRefs,
   time_limit_seconds:timeLimit,
   integrated:/^(true|1|yes|co|có)$/i.test(trim('integrated'))
  };
 });
 const errors=[],ids=new Set();
 const questions=qs.map((q,i)=>{q={...q,review_status:'DRAFT',version:Number(q.version)||1,updated_at:now()};validateQuestion(q).forEach(e=>errors.push(`Row ${i+1}: ${e}`));if(ids.has(q.id))errors.push(`Row ${i+1}: duplicate id ${q.id}`);ids.add(q.id);return q;});
 assert(questions.length>0,'Import contains no questions');return {questions,errors};
}
export const QUESTION_TEMPLATE_HEADERS=QUESTION_HEADERS.filter(header=>header!=='full_question_json');
/** Two ready-to-import examples; the extra columns are optional for a first draft. */
export function questionTemplateRows(){
 const rubric=(accuracy,reasoning,example)=>[{label:'Accuracy',max:2,expected:accuracy},{label:'Reasoning',max:2,expected:reasoning},{label:'Example / verification',max:1,expected:example}];
 const examples=[
  {id:'Q-001',family_id:'F-001',lecture_ids:[1],question_group:'A',difficulty_band:'standard',prompt_en:'Explain the difference between data and information, then name one decision a database can support that a plain file cannot.',prompt_vi:'Giải thích sự khác nhau giữa dữ liệu và thông tin, sau đó nêu một quyết định mà cơ sở dữ liệu hỗ trợ được còn tệp đơn lẻ thì không.',context:'Use one concrete example from an online learning system.',expected_key_points:['Data are raw recorded facts; information is data organised and interpreted for a purpose.','A database enforces shared structure, constraints and concurrent access.','The answer names a concrete decision and the data used to make it.'],rubric:rubric('Distinguishes data from information with a precise, non-circular definition.','Links the distinction to structure, constraints or shared access.','Gives a specific example and states what it verifies.'),time_limit_seconds:120},
  {id:'Q-002',family_id:'F-002',lecture_ids:[2],question_group:'B',difficulty_band:'standard',prompt_en:'A student table lets the same email appear twice. Which constraint would you add, what happens to existing duplicates, and how would you verify the fix?',prompt_vi:'Bảng sinh viên đang cho phép một email xuất hiện hai lần. Bạn thêm ràng buộc nào, chuyện gì xảy ra với dữ liệu trùng hiện có, và kiểm chứng cách sửa thế nào?',context:'Table: student(student_id, full_name, email).',expected_key_points:['Adds a UNIQUE constraint on email, or a normalised email column plus UNIQUE.','Existing duplicates must be identified and merged or corrected before the constraint is applied.','Verification uses a duplicate query before and after the constraint, plus a rejected insert test.'],rubric:rubric('Names a unique constraint on the normalized email value.','Explains the cleanup order and why the constraint cannot be applied first.','Describes a concrete query or rejected-insert check.'),time_limit_seconds:120}
 ];
 return [QUESTION_TEMPLATE_HEADERS,...examples.map(q=>QUESTION_TEMPLATE_HEADERS.map(header=>({
  id:q.id,family_id:q.family_id,lecture_ids:q.lecture_ids.join(';'),question_group:q.question_group,difficulty_band:q.difficulty_band,prompt_en:q.prompt_en,prompt_vi:q.prompt_vi,context:q.context,expected_key_points_json:JSON.stringify(q.expected_key_points),rubric_json:JSON.stringify(q.rubric),source_refs_json:'[]',time_limit_seconds:q.time_limit_seconds,integrated:'false'
 })[header]))];
}
/** Import either a minimal class roster or the lecturer's full grade export.
 *  Identifiers remain strings; private grades, DOB, gender and administrative IDs
 *  are deliberately not imported into the examination workspace. */
export function parseStudents(text){return parseStudentsRows(parseCSV(text));}
export function parseStudentsRows(rows){
 assert(Array.isArray(rows)&&rows.length>1,'Danh sách sinh viên trống');
 const headers=rows[0].map(v=>v.trim());
 const keys=headers.map(normalize);
 const find=(...aliases)=>aliases.map(a=>keys.indexOf(normalize(a))).find(i=>i>=0)??-1;
 const idx={
  student_id:find('student_id','student id','student code'),
  full_name:find('full_name','full name','student name'),
  class_name:find('class_name','class name','course class')
 };
 const missing=Object.entries(idx).filter(([,i])=>i<0).map(([k])=>k);
 assert(!missing.length,
  'Thiếu cột '+missing.join(', ')+'. Hỗ trợ student_id/full_name/class_name hoặc Student Code/Student Name/Course Class.');
 const format=keys.includes('student code')&&keys.includes('course class')?'grades-lecturer':'student-roster';
 const errors=[],seen=new Set();
 const students=rows.slice(1).map((r,i)=>{
  const rowNo=i+2;
  const s=Object.fromEntries(Object.entries(idx).map(([key,index])=>[key,String(r[index]??'').trim()]));
  if(!s.student_id||!s.full_name||!s.class_name)errors.push(`Dòng ${rowNo}: thiếu mã sinh viên, họ tên hoặc lớp`);
  if(s.student_id&&seen.has(s.student_id))errors.push(`Dòng ${rowNo}: mã sinh viên trùng trong file (${s.student_id})`);
  if(s.student_id)seen.add(s.student_id);
  if(s.student_id&&/^[=+@-]/.test(s.student_id))errors.push(`Dòng ${rowNo}: mã sinh viên không hợp lệ`);
  if(s.student_id&&/[\x00-\x1f]/.test(s.student_id))errors.push(`Dòng ${rowNo}: mã sinh viên chứa ký tự điều khiển`);
  return s;
 });
 return {
  students,errors,format,
  columns:Object.fromEntries(Object.entries(idx).map(([k,i])=>[k,headers[i]])),
  ignored_columns:headers.filter((_,i)=>!Object.values(idx).includes(i))
 };
}
/** Add or refresh a roster without ever replacing attempts, grade snapshots or scores.
 *  With `replaceClasses`, the same call also removes the students of those classes who
 *  are absent from `rows` and hold no attempt, so a roster is replaced in one
 *  transaction. A student who has an attempt is always kept. */
export function mergeStudents(state,rows,{updateExisting=false,format='student-roster',filename='',replaceClasses=null}={}){
 assert(Array.isArray(rows)&&rows.length>0,'No students to import');
 const byId=new Map(state.students.map(x=>[x.student_id,x]));
 // Validate every row before the first change, so a bad file leaves the roster as it was.
 const seen=new Set();
 for(const incoming of rows){
  assert(typeof incoming?.student_id==='string'&&incoming.student_id.trim()&&typeof incoming.full_name==='string'&&incoming.full_name.trim()&&typeof incoming.class_name==='string'&&incoming.class_name.trim(),'Missing required student fields');
  assert(!seen.has(incoming.student_id),'Duplicate student ID within import: '+incoming.student_id);
  seen.add(incoming.student_id);
 }
 let added=0,updated=0,skipped=0;
 for(const incoming of rows){
  const prior=byId.get(incoming.student_id);
  if(!prior){
   const student={student_id:incoming.student_id,full_name:incoming.full_name,class_name:incoming.class_name};
   state.students.push(student);byId.set(student.student_id,student);added++;
  }else if(prior.full_name===incoming.full_name&&prior.class_name===incoming.class_name){skipped++;}
  else if(updateExisting){prior.full_name=incoming.full_name;prior.class_name=incoming.class_name;updated++;}
  else skipped++;
 }
 const result={added,updated,skipped};
 if(replaceClasses){
  const incoming=new Set(rows.map(r=>r.student_id)),classes=new Set(replaceClasses);
  let removed=0,kept=0;
  state.students=state.students.filter(s=>{
   if(!classes.has(s.class_name)||incoming.has(s.student_id))return true;
   if(studentHasAttempt(state,s.student_id)){kept++;return true;}
   removed++;return false;
  });
  result.removed=removed;result.kept=kept;
 }
 event(state,'STUDENTS_IMPORTED',{...result,format,filename});
 return result;
}
export function parseBulkStudents(text,defaultClassName=''){
 const cls=String(defaultClassName||'').trim();
 const lines=String(text||'').split(/\r?\n/).map(l=>l.trim()).filter(Boolean);
 const rows=[];
 const usedIds=new Set();
 lines.forEach((line,idx)=>{
  const parts=line.includes('\t')?line.split('\t'):line.includes(',')?line.split(','):line.includes(';')?line.split(';'):null;
  let student_id='',full_name='',class_name=cls;
  if(parts&&parts.length>=2){
   const a=parts[0].trim(),b=parts[1].trim(),c=parts[2]?.trim();
   // Accept either "ID, Name[, Class]" or "Name, ID[, Class]"
   if(/^[A-Za-z0-9_.-]{2,32}$/.test(a)&&!/^\d+$/.test(b)){student_id=a;full_name=b;}
   else if(/^[A-Za-z0-9_.-]{2,32}$/.test(b)&&!/^\d+$/.test(a)){student_id=b;full_name=a;}
   else{student_id=a;full_name=b;}
   if(c)class_name=c;
  }else{
   full_name=line;
   let seq=idx+1;
   do{student_id=`SV${String(seq).padStart(3,'0')}`;seq++;}while(usedIds.has(student_id));
  }
  if(!full_name)return;
  if(!student_id){let seq=idx+1;do{student_id=`SV${String(seq).padStart(3,'0')}`;seq++;}while(usedIds.has(student_id));}
  usedIds.add(student_id);
  rows.push({student_id,full_name,class_name:class_name||'Lớp mặc định'});
 });
 return rows;
}
export function duplicateReport(questions){
 const exact=[],near=[],map=new Map();
 const items=questions.filter(q=>q.prompt_en?.trim()).map(q=>({q,n:normalize(q.prompt_en),tokens:new Set(normalize(q.prompt_en).split(' '))}));
 items.forEach(({q,n})=>{if(map.has(n))exact.push([map.get(n),q.id]);else map.set(n,q.id);});
 for(let i=0;i<items.length;i++)for(let j=i+1;j<items.length;j++){
  const a=items[i],b=items[j];if(a.n===b.n)continue;
  const intersection=[...a.tokens].filter(t=>b.tokens.has(t)).length,union=new Set([...a.tokens,...b.tokens]).size;
  if(union&&intersection/union>=0.72)near.push({a:a.q.id,b:b.q.id,similarity:Math.round(intersection/union*100)});
 }
 return {exact,near};
}
export function gradeRows(state,examId){
 const h=['Exam','Class','Student ID','Full name','Attempt','Q1 ID','Q1 lectures','Q1 score','Q2 ID','Q2 lectures','Q2 score','Total /10','Status','Feedback','Completed at'];
 const rows=state.attempts.filter(a=>!examId||a.exam_id===examId).map(a=>{
  const xs=activeAssignments(a),one=xs[0],two=xs[1],s1=one?scoreTotal(one.scores,one.snapshot.rubric):null,s2=two?scoreTotal(two.scores,two.snapshot.rubric):null;
  // A missing score is not a zero: the total stays blank unless both halves are real numbers.
  const total=s1!==null&&s2!==null?s1+s2:'';
  return [a.exam_snapshot.name,a.student_snapshot.class_name,a.student_id,a.student_snapshot.full_name,a.attempt_no,one?.snapshot.id??'',one?.snapshot.lecture_ids.join(';')??'',s1??'',two?.snapshot.id??'',two?.snapshot.lecture_ids.join(';')??'',s2??'',total,a.status,xs.map(x=>x.feedback).filter(Boolean).join(' | '),a.completed_at??''];
 });return [h,...rows];
}
/* The backup envelope is versioned separately from the workspace record
 * (SCHEMA_VERSION). Format 1 is the historical {kind, schema_version:1, mode, state}
 * backup; format 2 adds metadata plus an async-verified state checksum. */
const BACKUP_KIND='HSB3102E_ORAL_BACKUP';
const BACKUP_FORMAT_V2=2;
/* Shared workspace-state validation for legacy and v2 backups. backup.js calls this
 * after its async checksum check, so both validation paths enforce the same rules. */
export function validateBackupState(s){
 assert(s&&typeof s==='object'&&!Array.isArray(s),'Backup state missing');
 for(const key of ['questions','students','exams','attempts','audit'])assert(Array.isArray(s[key]),`Backup missing ${key}`);
 assert(s.settings&&typeof s.settings.examiner==='string','Backup settings missing');
 for(const [key,id] of [['questions','id'],['students','student_id'],['exams','id'],['attempts','id']])assert(new Set(s[key].map(x=>x[id])).size===s[key].length,`Duplicate ${key} identifiers`);
 s.students.forEach(x=>assert(typeof x.student_id==='string'&&!!x.student_id.trim()&&typeof x.full_name==='string'&&!!x.full_name.trim()&&typeof x.class_name==='string'&&!!x.class_name.trim(),'Invalid student'));
 s.audit.forEach(x=>assert(x&&typeof x.type==='string'&&x.details&&typeof x.details==='object','Invalid audit record'));
 // A reference row that still needs conversion is kept in the workspace but is not drawable.
 // It is a valid backup record. An actionable approved question must carry an oral prompt;
 // source references are advisory, because quick-add and the editor accept a question as
 // it is. A missing reference must never make a workspace impossible to back up.
 s.questions.forEach(q=>{
  assert(validateQuestion(q).length===0,`Invalid question ${q.id}`);
  if(q.review_status==='APPROVED'&&!q.conversion_required)assert((typeof q.prompt_en==='string'&&q.prompt_en.trim().length>=6)||(typeof q.prompt_vi==='string'&&q.prompt_vi.trim().length>=6),`Invalid question ${q.id}`);
 });s.exams.forEach(validateExam);
 s.attempts.forEach(a=>{
  assert(s.exams.some(e=>e.id===a.exam_id)&&s.students.some(x=>x.student_id===a.student_id),'Broken attempt reference');
  assert(Number.isInteger(a.revision)&&a.student_snapshot&&a.exam_snapshot,'Missing attempt snapshot/revision');
  assert(['PENDING','IN_PROGRESS','PAUSED','READY','COMPLETED','ABSENT'].includes(a.status),'Invalid attempt status');
  a.assignments.forEach(x=>{assert(validateQuestion(x.snapshot).length===0,'Invalid question snapshot');scoreTotal(x.scores,x.snapshot.rubric);assert([1,2].includes(x.slot)&&typeof x.active==='boolean'&&x.timer&&Number.isFinite(x.timer.remaining),'Invalid assignment');});
  const active=activeAssignments(a);assert(active.length===0||(active.length===2&&active[0].slot===1&&active[1].slot===2&&active[0].snapshot.family_id!==active[1].snapshot.family_id),'Invalid active pair');
  if(a.status==='COMPLETED')assert(active.length===2&&active.every(x=>x.exposed_at&&scoreTotal(x.scores,x.snapshot.rubric)!==null),'Invalid completed grade');
 });return s;
}
export function validateBackup(b,mode){
 assert(b&&typeof b==='object'&&!Array.isArray(b),'Invalid backup');
 assert(b.kind===BACKUP_KIND,'Unsupported backup schema');
 const format=b.schema_version;
 assert(format===SCHEMA_VERSION||format===BACKUP_FORMAT_V2,`Unsupported backup schema version ${format===undefined?'missing':format}; expected ${SCHEMA_VERSION} or ${BACKUP_FORMAT_V2}`);
 assert(b.mode===mode,'Demo and real backups cannot be mixed');
 // Checksums and v2-only metadata are verified asynchronously in backup.js; this
 // synchronous gate preserves v1 compatibility and validates the shared state shape.
 return validateBackupState(b.state);
}
export function quickQuestionFromText(text,{lecture=1,topic='',time=120,difficulty='standard',examiner='Giảng viên'}={}){
 const prompt=String(text??'').trim();
 assert(prompt.length>=2,'Vui lòng nhập nội dung câu hỏi.');
 const q=blankQuestion();
 const hasVi=/[ăâđêôơưáàảãạắằẳẵặấầẩẫậéèẻẽẹếềểễệíìỉĩịóòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵ]/i.test(prompt);
 q.prompt_vi=hasVi?prompt:'';
 q.prompt_en=prompt;
 q.lecture_ids=[Math.max(1,Number(lecture)||1)];
 q.integrated=false;
 q.topic_vi=String(topic??'').trim();
 q.topic=q.topic_vi;
 q.question_group='ALL';
 q.difficulty_band=difficulty==='stretch'?'stretch':'standard';
 q.time_limit_seconds=Math.max(30,Math.min(900,Number(time)||120));
 q.review_status='APPROVED';
 q.approved_by=examiner||'Giảng viên';
 q.approved_at=now();
 return q;
}
export function summarizeGrades(scores){
 const valid=(Array.isArray(scores)?scores:[]).filter(n=>typeof n==='number'&&Number.isFinite(n));
 const bins=[0,0,0,0,0];
 for(const n of valid){bins[Math.min(4,Math.max(0,Math.floor(n/2)))]++;}
 if(!valid.length)return {count:0,avg:null,min:null,max:null,passCount:0,passRate:0,bins};
 const sum=valid.reduce((a,b)=>a+b,0);
 const passCount=valid.filter(n=>n>=5).length;
 return {
  count:valid.length,
  avg:sum/valid.length,
  min:Math.min(...valid),
  max:Math.max(...valid),
  passCount,
  passRate:Math.round((passCount/valid.length)*100),
  bins
 };
}
export function studentExamStatus(studentId,attempts,examId=''){
 const list=(Array.isArray(attempts)?attempts:[])
  .filter(a=>a.student_id===studentId&&(!examId||a.exam_id===examId))
  .sort((a,b)=>(b.attempt_no||0)-(a.attempt_no||0));
 if(!list.length)return {status:'PENDING',score:null,completedCount:0,attemptId:''};
 const completed=list.filter(a=>a.status==='COMPLETED');
 const latest=completed[0]||list[0];
 let score=null;
 if(latest.status==='COMPLETED'){
  const xs=activeAssignments(latest);
  if(xs.length===2){
   const s1=scoreTotal(xs[0].scores,xs[0].snapshot.rubric);
   const s2=scoreTotal(xs[1].scores,xs[1].snapshot.rubric);
   if(s1!==null&&s2!==null)score=s1+s2;
  }
 }
 return {status:latest.status,score,completedCount:completed.length,attemptId:latest.id};
}

/* ---------- scoped clear and reset operations ----------
 * Each function below changes `state` in place and is written to run inside ONE
 * db.transact() callback, so IndexedDB applies the whole change or none of it. None of
 * them removes a grade by surprise: an attempt keeps its own question snapshots, and a
 * student who has any attempt is kept, because a workspace that references a missing
 * student no longer passes backup validation. The *Plan() twins only count. */
export const FINISHED_ATTEMPT_STATUSES=['COMPLETED','ABSENT'];
function studentHasAttempt(state,studentId){return (state.attempts||[]).some(a=>a.student_id===studentId);}
function forgetDrawHistory(state){
 if(!state.settings)return;
 delete state.settings.roulette_bag;delete state.settings.roulette_history;delete state.settings.roulette_last;
}
/** "Xóa toàn bộ câu hỏi": empty the bank together with the roulette's draw pool and
 *  history. Attempts keep their snapshots, so every grade stays readable. */
export function clearQuestionsPlan(state){
 return {questions:(state?.questions||[]).length,history:(state?.settings?.roulette_history||[]).length,
  bag:(state?.settings?.roulette_bag||[]).length,studentsKept:(state?.students||[]).length,
  examsKept:(state?.exams||[]).length,attemptsKept:(state?.attempts||[]).length};
}
export function clearQuestions(state,{rollbackChecksum=null}={}){
 const removed=(state.questions||[]).length;
 state.questions=[];
 forgetDrawHistory(state);
 event(state,'QUESTION_BANK_CLEARED',{removed,attempts_preserved:(state.attempts||[]).length,rollback_checksum:rollbackChecksum});
 return {removed};
}
/** "Xóa toàn bộ sinh viên": who a roster clear may remove — every student of one class,
 *  or of the whole course, who holds no attempt. Students with an attempt are reported
 *  as kept and are never removed. */
export function clearStudentsPlan(state,{className=''}={}){
 const list=(state?.students||[]).filter(s=>!className||s.class_name===className);
 const ids=list.filter(s=>!studentHasAttempt(state,s.student_id)).map(s=>s.student_id);
 return {className,total:list.length,ids,kept:list.length-ids.length};
}
export function clearStudents(state,{className='',rollbackChecksum=null}={}){
 const plan=clearStudentsPlan(state,{className}),ids=new Set(plan.ids);
 state.students=state.students.filter(s=>!ids.has(s.student_id));
 event(state,'ROSTER_CLEARED',{class_name:className||null,removed:ids.size,kept_for_grades:plan.kept,rollback_checksum:rollbackChecksum});
 return {removed:ids.size,kept:plan.kept};
}
/** "Đặt lại lịch sử quay": forget what the roulette drew and start a full new cycle.
 *  No question, attempt or grade is touched. */
export function resetDrawHistoryPlan(state){
 const bag=state?.settings?.roulette_bag;
 return {history:(state?.settings?.roulette_history||[]).length,bag:(bag||[]).length,cycle:Array.isArray(bag),
  last:!!state?.settings?.roulette_last};
}
export function resetDrawHistory(state){
 const plan=resetDrawHistoryPlan(state);
 forgetDrawHistory(state);
 event(state,'DRAW_HISTORY_RESET',{removed_entries:plan.history,cycle_remaining:plan.bag});
 return {removed:plan.history};
}
/** "Đặt lại kỳ thi": the unfinished attempts of one exam are removed; completed and
 *  absent records stay unless the instructor explicitly includes them. */
export function resetExamPlan(state,examId){
 const list=(state?.attempts||[]).filter(a=>a.exam_id===examId);
 const finished=status=>list.filter(a=>a.status===status).length;
 const completed=finished('COMPLETED'),absent=finished('ABSENT');
 return {examId,unfinished:list.length-completed-absent,completed,absent};
}
export function resetExam(state,examId,{includeCompleted=false,rollbackChecksum=null}={}){
 assert(state.exams.some(e=>e.id===examId),'Không tìm thấy đợt thi.');
 const plan=resetExamPlan(state,examId),before=state.attempts.length;
 state.attempts=state.attempts.filter(a=>a.exam_id!==examId||(FINISHED_ATTEMPT_STATUSES.includes(a.status)&&!includeCompleted));
 const removed=before-state.attempts.length;
 event(state,'EXAM_RESET',{exam_id:examId,removed,unfinished_removed:plan.unfinished,
  completed_removed:includeCompleted?plan.completed:0,absent_removed:includeCompleted?plan.absent:0,rollback_checksum:rollbackChecksum});
 return {removed};
}

