/** HSB3102E bilingual, database-only bank installation. Non-destructive migration. */
import * as C from './core.js';
import {assessmentImportIssues} from './assessment-quality.js';
import {structuredQuestionIssues,isStructuredExamReady} from './structured-quality.js';
export const CURATED_SEED_FLAG='curated_bank_v2';
/** Set once questions stored as DRAFT by an older version have been accepted. */
export const LOADED_QUESTIONS_FLAG='loaded_questions_accepted_v1';
const LEGACY_PUBLIC_ID=/^(S\d{2}-F\d{2}-[AB]|INT-\d{2}-B)$/;
const PREVIOUS_CURATED_ID=/^HSB2-(?:S\d{2}-F\d{2}|X\d{2})-[AB]$/;
const CURRENT_CURATED_ID=/^HSB3-(?:S\d{2}-F\d{2}|X\d{2})-[AB]$/;
export function validateCuratedPayload(payload){
 C.assert(payload?.kind==='HSB3102E_CURATED_BILINGUAL_V2'&&payload.version===2&&Array.isArray(payload.questions)&&payload.questions.length===180,'Ngân hàng CSDL song ngữ chưa đủ 180 câu hoặc sai phiên bản 2.');
 const seen=new Set();
 for(const q of payload.questions){
  C.assert(CURRENT_CURATED_ID.test(q.id)&&!seen.has(q.id),'Mã câu hỏi không hợp lệ hoặc bị trùng: '+q.id);
  seen.add(q.id);
  C.assert(q.prompt_en?.trim().length>120&&q.prompt_vi?.trim().length>120
   &&q.expected_key_points_vi?.length===q.expected_key_points?.length
   &&q.rubric?.length===3&&q.rubric.every(r=>r.expected_vi?.trim())
   &&q.course_id==='HSB3102E','Câu hỏi thiếu dữ kiện/bản dịch/định danh môn học: '+q.id);
  C.assert(C.validateQuestion(q,true).length===0,'Câu hỏi không hợp lệ: '+q.id);
 }
 return true;
}
function isUnreviewedGeneratedQuestion(q,mode){
 if(LEGACY_PUBLIC_ID.test(q.id))
  return q.version===1&&(
   String(q.approved_by||'').startsWith('PUBLIC PREVIEW')
   ||String(q.source_status||'').startsWith('Aligned to supplied handbook sections'));
 if(PREVIOUS_CURATED_ID.test(q.id))
  return q.version===1&&
   String(q.source_status||'').startsWith('2026 authoring draft aligned')&&
   (!q.approved_by||q.approved_by==='DEMO ONLY');
 return false;
}
/** Changes only question eligibility and adds new IDs. Historical attempts/snapshots remain intact. */
export function installCuratedBank(state,payload,mode='real'){
 C.assert(state&&state.settings&&Array.isArray(state.questions)&&Array.isArray(state.attempts)&&Array.isArray(state.audit),'Workspace invalid: cannot install question bank');
 if(state.settings[CURATED_SEED_FLAG])return {value:false};
 validateCuratedPayload(payload);
 if(mode==='demo'&&state.attempts.length===0&&state.questions.every(q=>q.id.startsWith('DEMO-')))state.questions=[];
 let archived=0,added=0;
 for(const old of state.questions){
  if(isUnreviewedGeneratedQuestion(old,mode)&&old.review_status!=='ARCHIVED'){
   old.review_status='ARCHIVED';
   old.source_status='Superseded by database-specific bilingual v2; historical attempt snapshots and scores are retained.';
   archived++;
  }
 }
 const ids=new Set(state.questions.map(q=>q.id));
 for(const q of payload.questions)if(!ids.has(q.id)){
  state.questions.push({...q,review_status:mode==='demo'?'APPROVED':'DRAFT',approved_by:mode==='demo'?'DEMO ONLY':undefined});
  ids.add(q.id);added++;
 }
 state.settings[CURATED_SEED_FLAG]=true;
 C.event(state,'DATABASE_FOCUSED_BANK_V2_INSTALLED',{count:added,prior_generated_archived:archived,mode,version:2,prior_attempts_preserved:state.attempts.length});
 return {value:added};
}

/** Separate idempotent rollout: also applies to browsers where V2 was already installed. */
export function activateExamQualityGate(state){
 C.assert(state?.settings&&Array.isArray(state.questions)&&Array.isArray(state.attempts),'Invalid workspace for quality-gate activation');
 if(state.settings.require_faculty_context_review===true&&state.settings.legacy_context_review_version===1)return {value:false};
 const prior=state.attempts.length;
 state.settings.require_faculty_context_review=true;
 state.settings.legacy_context_review_version=1;
 C.event(state,'FACULTY_CONTEXT_GATE_ACTIVATED',{
  historical_questions:state.questions.filter(q=>/^(S\d{2}-F\d{2}-[AB]|INT-\d{2}-B)$/.test(q.id)).length,
  saved_attempts:prior,review_version:1,
  rule:'An APPROVED label alone cannot make an old question eligible; require bilingual answerability and explicit faculty sign-off.'
 });
 return {value:true};
}


/** Canonical HSB3102E V3 one-time migration. Complete bank is automatically usable.
 * Preexisting records, instructor changes, grades, exams and snapshots remain in
 * the workspace but older active questions are archived to avoid unsafe draws.
 */
export const CANONICAL_SEED_FLAG='canonical_bank_v3';
const CANONICAL_ID=/^HSB4-(?:S\d{2}-F\d{2}|X\d{2})-[AB]$/;
export function validateCanonicalPayload(payload){
 C.assert(payload?.kind==='HSB3102E_CANONICAL_BILINGUAL_V3'&&payload.version===3&&
  Array.isArray(payload.questions)&&payload.questions.length===500,
  'Bộ đề HSB3102E V3 phải có đủ 500 câu song ngữ.');
 const ids=new Set(),families=new Map();
 for(const q of payload.questions){
  C.assert(CANONICAL_ID.test(q.id)&&!ids.has(q.id),'Trùng hoặc sai mã câu HSB4: '+q.id);
  ids.add(q.id);
  const errors=[...C.validateQuestion(q,true),...assessmentImportIssues(q)];
  C.assert(!errors.length,'Lỗi bộ đề '+q.id+': '+errors.join('; '));
  C.assert(q.review_status==='APPROVED'&&q.assessment_review?.status==='AUTO_VALIDATED'
   &&q.assessment_review?.rule_version===2&&q.assessment_review?.question_version===q.version,
   'Câu V3 chưa được máy kiểm tra hoặc trạng thái không hợp lệ: '+q.id);
  const groups=families.get(q.family_id)||[];
  groups.push(q.question_group);families.set(q.family_id,groups);
 }
 C.assert(families.size===250,'Cần đủ 250 họ câu hỏi.');
 for(const [name,groups]of families)C.assert(groups.length===2&&
  groups.includes('A')&&groups.includes('B'),'Họ câu phải có một A và một B: '+name);
 for(let l=1;l<=8;l++){
  const current=payload.questions.filter(q=>q.lecture_ids.length===1&&q.lecture_ids[0]===l);
  C.assert(current.length===60&&current.filter(q=>q.question_group==='A').length===30
  &&current.filter(q=>q.question_group==='B').length===30,
  'Bài '+l+' phải có 30 câu A và 30 câu B.');
 }
 C.assert(payload.questions.filter(q=>q.integrated).length===20,'Phải có 20 câu tích hợp.');
 return true;
}
export function installCanonicalBank(state,payload,mode='real'){
 C.assert(state?.settings&&Array.isArray(state.questions)&&Array.isArray(state.attempts)
  &&Array.isArray(state.exams)&&Array.isArray(state.audit),'Dữ liệu kỳ thi chưa hợp lệ.');
 if(state.settings[CANONICAL_SEED_FLAG])return {value:false};
 validateCanonicalPayload(payload); // preflight before touching any data
 const oldExamCopies=state.attempts.length;
 let archived=0,added=0;
 for(const q of state.questions){
  // Archived, NOT deleted. Prior snapshots are never rewritten.
  if(!CANONICAL_ID.test(q.id)&&q.review_status!=='ARCHIVED'){q.review_status='ARCHIVED';archived++;}
 }
 const existing=new Set(state.questions.map(q=>q.id));
 for(const original of payload.questions){
  if(existing.has(original.id))continue; // never overwrite a user-edited canonical question
  state.questions.push(structuredClone(original));
  existing.add(original.id);
  added++;
 }
 state.settings[CANONICAL_SEED_FLAG]=true;
 state.settings.auto_accept_valid_questions=true;
 state.settings.require_faculty_context_review=true; // still performs STRICT machine QA on draws
 state.settings.legacy_context_review_version=2;
 C.event(state,'CANONICAL_BILINGUAL_BANK_AUTO_INSTALLED',{
  version:3,added,archived,mode,prior_attempts_preserved:oldExamCopies,
  auto_accept:true,faculty_approval_required:false
 });
 return {value:added};
}


/** V4 replaces the *active* pool without changing immutable attempt snapshots. */
export const STRUCTURED_SEED_FLAG='structured_exam_bank_v4';
const V4_ID=/^HSB5-(?:S\d{2}-F\d{2}|X\d{2})-[AB]$/;
export function validateStructuredPayload(payload){
 C.assert(payload?.kind==='HSB3102E_STRUCTURED_BILINGUAL_V4'
  &&payload.version===4&&Array.isArray(payload.questions)&&payload.questions.length===500,
  'Bộ HSB3102E V4 phải chứa đủ 500 câu hỏi có bảng.');
 const ids=new Set(),families=new Map();
 for(const q of payload.questions){
  C.assert(V4_ID.test(q.id)&&!ids.has(q.id),'Mã câu V4 trùng hoặc không hợp lệ: '+q.id);
  ids.add(q.id);
  const errors=[...C.validateQuestion(q,true),...structuredQuestionIssues(q)];
  C.assert(!errors.length,'Câu '+q.id+' thiếu dữ kiện: '+errors.join('; '));
  C.assert(isStructuredExamReady(q),'Câu V4 chưa được kiểm thử thành công: '+q.id);
  const groups=families.get(q.family_id)||[];
  groups.push(q.question_group);families.set(q.family_id,groups);
 }
 C.assert(families.size===250,'V4 phải có 250 họ A/B khác nhau.');
 for(const [id,g]of families)C.assert(g.length===2&&g.includes('A')&&g.includes('B'),
  'Họ câu V4 phải có một câu A và một câu B: '+id);
 for(let l=1;l<=8;l++){
  const rows=payload.questions.filter(q=>q.lecture_ids.length===1&&q.lecture_ids[0]===l);
  C.assert(rows.length===60&&rows.filter(q=>q.question_group==='A').length===30
   &&rows.filter(q=>q.question_group==='B').length===30,'Bài '+l+' phải có 60 câu A/B cân đối.');
  C.assert(rows.filter(q=>q.cognitive_level==='analyse-evaluate').length>=20,
   'Bài '+l+' cần ít nhất 20 câu chuyên sâu.');
 }
 return true;
}
export function installStructuredBank(state,payload,mode='real'){
 C.assert(state?.settings&&Array.isArray(state.questions)&&Array.isArray(state.attempts)
  &&Array.isArray(state.exams)&&Array.isArray(state.audit),
  'Workspace chưa sẵn sàng, không thể nâng cấp bộ câu hỏi.');
 if(state.settings[STRUCTURED_SEED_FLAG])return {value:false};
 validateStructuredPayload(payload); // fail BEFORE any mutation
 let archived=0,added=0;
 for(const q of state.questions)if(!V4_ID.test(q.id)&&q.review_status!=='ARCHIVED'){
  q.review_status='ARCHIVED';archived++;
 }
 const known=new Set(state.questions.map(q=>q.id));
 for(const q of payload.questions)if(!known.has(q.id)){
  state.questions.push(structuredClone(q));known.add(q.id);added++;
 }
 state.settings[STRUCTURED_SEED_FLAG]=true;
 state.settings.structured_exam_v4=true;
 state.settings.auto_accept_valid_questions=true;
 state.settings.require_faculty_context_review=true;
 C.event(state,'STRUCTURED_BILINGUAL_V4_INSTALLED',{
  version:4,created:added,prior_archived:archived,preserved_attempts:state.attempts.length,
  mode,faculty_approval_required:false
 });
 return {value:added};
}

export const VIETNAMESE_BANK_SEED_FLAG='vietnamese_bank_800_v1';
export const VIETNAMESE_BANK_REVISION_FLAG='vietnamese_bank_content_revision';
export const VIETNAMESE_BANK_SOURCE='HSB3102E_500_VI';
const VIETNAMESE_BANK_SOURCES=new Set(['HSB3102E_800_VI',VIETNAMESE_BANK_SOURCE]);
const VIETNAMESE_BANK_LECTURE_COUNTS=[60,58,60,58,58,58,58,58];
const VIETNAMESE_BANK_FORM_COUNTS={
 'Giải thích SQL':98,'Hỏi đáp ngắn':192,'Tìm và sửa lỗi SQL':56,
 'Viết câu lệnh SQL':56,'Đọc kết quả SQL':98
};
const VIETNAMESE_ID=/^HSB7-[A-Z0-9-]+-[AB]$/;
const VIETNAMESE_LEVELS=new Set(['Cơ bản','Hiểu bản chất','Vận dụng','Phân tích']);
export function isVietnameseSourceQuestion(question){return VIETNAMESE_BANK_SOURCES.has(question?.source_bank);}
export function validateVietnamesePayload(payload){
 C.assert(payload?.kind==='HSB3102E_VIETNAMESE_BANK_V1'&&payload.version===1
  &&Array.isArray(payload.questions)&&payload.questions.length===500,
  'Ngân hàng tiếng Việt phải có đúng 500 câu.');
 const ids=new Set(),families=new Map(),singleLessonCounts=Array(8).fill(0),formCounts={};
 for(const q of payload.questions){
  C.assert(VIETNAMESE_ID.test(q.id)&&!ids.has(q.id),'Mã câu bị trùng hoặc sai định dạng: '+q.id);ids.add(q.id);
  C.assert(q.source_bank===VIETNAMESE_BANK_SOURCE&&q.course_id==='HSB3102E','Câu hỏi không thuộc bộ nguồn HSB3102E 500.');
  C.assert(typeof q.prompt_vi==='string'&&q.prompt_vi.trim().length>=8,'Câu hỏi thiếu nội dung tiếng Việt: '+q.id);
  C.assert(VIETNAMESE_LEVELS.has(q.difficulty_label),'Câu hỏi thiếu mức độ gốc: '+q.id);
  C.assert(q.question_group===q.id.slice(-1)&&q.family_id===q.id.slice(0,-2),'Mã nhóm/cặp không khớp: '+q.id);
  C.assert(q.integrated===(q.lecture_ids.length>1),'Phân loại câu tích hợp không khớp: '+q.id);
  formCounts[q.question_form]=(formCounts[q.question_form]||0)+1;
  C.assert(q.rubric?.length===3&&q.rubric.every((r,i)=>r.max===[2,2,1][i]),'Câu hỏi thiếu khung chấm 2/2/1: '+q.id);
  if(q.lecture_ids.length===1)singleLessonCounts[q.lecture_ids[0]-1]++;
  for(const table of q.tables||[])C.assert(Array.isArray(table.headers)&&Array.isArray(table.rows)
   &&table.rows.every(row=>row.length===table.headers.length)
   &&(table.kind==='schema'?table.rows.length===0:table.kind==='data'&&table.headers.length>0&&table.rows.length>0
    &&Array.isArray(table.column_types)&&table.column_types.length===table.headers.length
    &&table.column_types.every(type=>type==='TEXT'||type==='NUMERIC')),
   'Bảng hoặc lược đồ dữ kiện sai cấu trúc: '+q.id);
  const errors=C.validateQuestion(q);
  C.assert(!errors.length,'Câu hỏi sai cấu trúc '+q.id+': '+errors.join('; '));
  const members=families.get(q.family_id)||[];members.push(q);families.set(q.family_id,members);
 }
 C.assert(families.size===250,'Ngân hàng phải có 250 cặp A/B.');
 const pairedForms={'Hỏi đáp ngắn':'Hỏi đáp ngắn','Giải thích SQL':'Đọc kết quả SQL','Tìm và sửa lỗi SQL':'Viết câu lệnh SQL'};
 for(const [family,members] of families){
  C.assert(members.length===2&&members.some(q=>q.question_group==='A')&&members.some(q=>q.question_group==='B'),'Cặp A/B không đủ: '+family);
  const a=members.find(q=>q.question_group==='A'),b=members.find(q=>q.question_group==='B');
  C.assert(JSON.stringify(a.lecture_ids)===JSON.stringify(b.lecture_ids),'Hai câu trong cặp A/B phải thuộc cùng bài: '+family);
  C.assert(a.integrated===b.integrated,'Phân loại tích hợp trong cặp A/B không khớp: '+family);
  C.assert(pairedForms[a.question_form]===b.question_form,'Dạng câu trong cặp A/B không khớp: '+family);
 }
 C.assert(singleLessonCounts.every((count,index)=>count===VIETNAMESE_BANK_LECTURE_COUNTS[index]),'Phân bố câu theo bài không hợp lệ.');
 C.assert(payload.questions.filter(q=>q.integrated).length===32,'Ngân hàng phải có 32 câu tích hợp.');
 C.assert(new Set(payload.questions.filter(q=>q.integrated).map(q=>q.family_id)).size===16,'Ngân hàng phải có đủ 16 cặp tích hợp.');
 C.assert(Object.entries(VIETNAMESE_BANK_FORM_COUNTS).every(([form,count])=>formCounts[form]===count)
  &&Object.keys(formCounts).length===Object.keys(VIETNAMESE_BANK_FORM_COUNTS).length,'Phân bố dạng câu không hợp lệ.');
 return true;
}

export function installVietnameseBank(state,payload,mode='real'){
 C.assert(state?.settings&&Array.isArray(state.questions)&&Array.isArray(state.attempts)
  &&Array.isArray(state.exams)&&Array.isArray(state.audit),'Workspace chưa sẵn sàng để thay ngân hàng.');
 if(state.settings[VIETNAMESE_BANK_SEED_FLAG])return {value:false};
 validateVietnamesePayload(payload);
 const incoming=new Set(payload.questions.map(q=>q.id));
 const collisions=state.questions.filter(q=>incoming.has(q.id));
 C.assert(!collisions.length,'Mã câu mới trùng với dữ liệu đang có. Hãy xuất bản sao và xử lý các mã trùng trước khi nâng cấp.');
 let archived=0;
 for(const q of state.questions)if(q.review_status!=='ARCHIVED'){q.review_status='ARCHIVED';archived++;}
 for(const q of payload.questions)state.questions.push({...q,source_bank_revision:5,review_status:mode==='demo'?'APPROVED':'DRAFT'});
 for(const exam of state.exams)if(['exam-mas4','exam-demo'].includes(exam.id)){
  exam.difficulty=['standard','stretch'];exam.integrated=true;
 }
 state.settings.language='vi';
 state.settings[VIETNAMESE_BANK_SEED_FLAG]=true;
 state.settings[VIETNAMESE_BANK_REVISION_FLAG]=5;
 state.settings[LOADED_QUESTIONS_FLAG]=true;
 C.event(state,'VIETNAMESE_BANK_500_INSTALLED',{
  added:500,prior_active_archived:archived,prior_attempts_preserved:state.attempts.length,
  mode,answers_in_source:false,detailed_rubric_in_source:false
 });
 return {value:500};
}

/** Refresh selected source questions and archive omitted source records. Attempt snapshots,
 * instructor answers/rubrics, review state for retained questions, and grades stay intact. */
export function updateVietnameseBankContent(state,payload,mode='real'){
 C.assert(state?.settings&&Array.isArray(state.questions)&&Array.isArray(state.attempts)
  &&Array.isArray(state.audit),'Workspace chưa sẵn sàng để cập nhật ngân hàng.');
 C.assert(state.settings[VIETNAMESE_BANK_SEED_FLAG],'Ngân hàng tiếng Việt chưa được cài đặt.');
 if(Number(state.settings[VIETNAMESE_BANK_REVISION_FLAG])>=5)return {value:false};
 validateVietnamesePayload(payload);
 const incoming=new Map(payload.questions.map(q=>[q.id,q]));
 const existing=new Map();
 for(const q of state.questions)if(isVietnameseSourceQuestion(q)){
  C.assert(!existing.has(q.id),'Mã câu nguồn bị trùng trong ngân hàng: '+q.id);
  existing.set(q.id,q);
 }
 const ids=new Set(incoming.keys());
 C.assert(!state.questions.some(q=>!isVietnameseSourceQuestion(q)&&ids.has(q.id)),
  'Mã câu nguồn trùng với câu hỏi khác; dừng cập nhật để giữ dữ liệu.');
 const sourceFields=['source_row','course_id','lecture_ids','question_group','difficulty_band','difficulty_label',
  'question_form','topic','topic_vi','title_vi','prompt_en','prompt_vi','context','context_vi','case_intro_en',
  'case_intro_vi','task_en','task_vi','response_instructions','response_instructions_vi','tables','glossary',
  'optional_sql','source_refs','integrated'];
 let updated=0,added=0,archived=0;
 for(const [id,source] of incoming){
  const current=existing.get(id);
  if(!current){
   state.questions.push({...C.clone(source),source_bank_revision:5,
    review_status:mode==='demo'?'APPROVED':'DRAFT'});
   added++;continue;
  }
  for(const field of sourceFields)current[field]=C.clone(source[field]);
  current.source_bank=VIETNAMESE_BANK_SOURCE;
  current.source_bank_revision=5;
  current.version=(Number(current.version)||1)+1;
  current.updated_at=C.now();
  updated++;
 }
 for(const current of existing.values())if(!incoming.has(current.id)&&current.review_status!=='ARCHIVED'){
  current.review_status='ARCHIVED';
  current.version=(Number(current.version)||1)+1;
  current.updated_at=C.now();
  archived++;
 }
 state.settings[VIETNAMESE_BANK_REVISION_FLAG]=5;
 C.event(state,'VIETNAMESE_BANK_CONTENT_REFRESHED',{
  revision:5,updated,added,archived,attempt_snapshots_untouched:true,preserved_attempts:state.attempts.length,
  preserved_instructor_fields:['expected_key_points','expected_key_points_vi','rubric','common_misconceptions',
   'optional_follow_up','optional_follow_up_vi','acceptable_alternatives'],retained_review_status_preserved:true
 });
 return {value:updated+added};
}

/* ---------- generic starter bank ----------
 * The public build bundles a small synthetic bank so a fresh clone is usable on first
 * open. It is profile-neutral: any course can ship one, and a course that has imported
 * its own questions is never overwritten (the flag is set once). */
export const STARTER_BANK_FLAG='starter_bank_v1';
export const STARTER_BANK_KIND='ORAL_EXAM_STARTER_V1';
export function validateStarterPayload(payload){
 C.assert(payload?.kind===STARTER_BANK_KIND&&Array.isArray(payload.questions)&&payload.questions.length>0,
  'Ngân hàng khởi đầu phải đúng định dạng và có ít nhất một câu hỏi.');
 const ids=new Set();
 for(const q of payload.questions){
  C.assert(typeof q.id==='string'&&!!q.id.trim()&&!ids.has(q.id),'Mã câu thiếu hoặc bị trùng: '+(q?.id||'?'));
  ids.add(q.id);
  const errors=C.validateQuestion(q);
  C.assert(!errors.length,'Câu hỏi khởi đầu sai cấu trúc '+q.id+': '+errors.join('; '));
 }
 return true;
}
/** Add the starter questions once. Returns how many were added; 0 means the bank was
 *  already installed or every id already existed (imported data always wins). */
export function installStarterBank(state,payload){
 C.assert(state?.settings&&Array.isArray(state.questions)&&Array.isArray(state.attempts),
  'Workspace chưa sẵn sàng để cài ngân hàng khởi đầu.');
 if(state.settings[STARTER_BANK_FLAG])return {value:0};
 validateStarterPayload(payload);
 const existing=new Set(state.questions.map(q=>q.id));
 const added=payload.questions.filter(q=>!existing.has(q.id));
 for(const q of added)state.questions.push({...C.clone(q),
  review_status:['DRAFT','APPROVED','ARCHIVED'].includes(q.review_status)?q.review_status:'APPROVED'});
 state.settings[STARTER_BANK_FLAG]=true;
 C.event(state,'STARTER_BANK_INSTALLED',{added:added.length,kind:STARTER_BANK_KIND});
 return {value:added.length};
}
/** Remove untouched starter/demo records from a real-mode workspace.
 *  Never deletes any question, student, or exam referenced by an attempt, and never
 *  touches custom user-added content. */
export function purgeUntouchedStarterData(state){
 if(!state||!Array.isArray(state.questions)||!Array.isArray(state.students)||!Array.isArray(state.exams))
  return {value:{questions:0,students:0,exams:0}};
 const attempts=Array.isArray(state.attempts)?state.attempts:[];
 const usedQ=new Set();
 const usedS=new Set();
 const usedE=new Set();
 for(const a of attempts){
  if(a?.student_id)usedS.add(a.student_id);
  if(a?.exam_id)usedE.add(a.exam_id);
  for(const x of (a?.assignments||[])){
   if(x?.snapshot?.id)usedQ.add(x.snapshot.id);
   if(x?.question_id)usedQ.add(x.question_id);
  }
 }
 const isStarterQ=q=>typeof q?.id==='string'&&q.id.startsWith('DEMO-')&&!usedQ.has(q.id);
 const isStarterS=s=>/^DEMO\d{3}$/.test(String(s?.student_id||''))&&s?.class_name==='HSB-DEMO'&&!usedS.has(s.student_id);
 const isStarterE=e=>e?.id==='exam-demo'&&e?.class_name==='HSB-DEMO'&&!usedE.has(e.id);
 const qBefore=state.questions.length,sBefore=state.students.length,eBefore=state.exams.length;
 state.questions=state.questions.filter(q=>!isStarterQ(q));
 state.students=state.students.filter(s=>!isStarterS(s));
 state.exams=state.exams.filter(e=>!isStarterE(e));
 const removed={
  questions:qBefore-state.questions.length,
  students:sBefore-state.students.length,
  exams:eBefore-state.exams.length
 };
 if(state.settings&&!state.questions.some(q=>String(q.id||'').startsWith('DEMO-'))){
  delete state.settings[STARTER_BANK_FLAG];
 }
 if(removed.questions||removed.students||removed.exams){
  C.event(state,'STARTER_DATA_PURGED',removed);
 }
 return {value:removed};
}
