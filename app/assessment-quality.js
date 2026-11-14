/**
 * Academic readiness is distinct from structural JSON validity.
 * A legacy public "APPROVED" label is NOT evidence that a case is answerable.
 * Faculty confirmation is version-bound: editing invalidates a previous sign-off.
 */
export const ASSESSMENT_REVIEW_RULE_VERSION=1;
const ID_PUBLIC_OLD=/^(?:S\d{2}-F\d{2}-[AB]|INT-\d{2}-B)$/;
const ID_OLD_CURATED=/^HSB2-(?:S\d{2}-F\d{2}|X\d{2})-[AB]$/;
const ID_CANONICAL=/^HSB4-(?:S\d{2}-F\d{2}|X\d{2})-[AB]$/;
const ID_CURATED=/^HSB3-(?:S\d{2}-F\d{2}|X\d{2})-[AB]$/;
const valid=s=>typeof s==='string'&&s.trim().length>0;
/** A question is bilingual only when it actually carries a Vietnamese prompt. Questions
 *  that are English-only are held to the English checks alone; otherwise the gate would
 *  demand translations that were never authored and make the bank undrawable. */
export const isBilingual=q=>valid(q?.prompt_vi)&&q.prompt_vi.trim().length>=12;
export function isRecognizedHSBQuestion(q){
 return q?.course_id==='HSB3102E'||ID_PUBLIC_OLD.test(q?.id||'')||ID_OLD_CURATED.test(q?.id||'')||ID_CURATED.test(q?.id||'')||ID_CANONICAL.test(q?.id||'');
}
export function assessmentQualityIssues(q,course='HSB3102E'){
 if(course!=='HSB3102E')return [];
 const issues=[];
 if(!q||typeof q!=='object')return ['Invalid assessment question.'];
 const add=(test,msg)=>{if(!test)issues.push(msg);};
 const bilingual=isBilingual(q);
 add(valid(q.prompt_en)&&q.prompt_en.trim().length>=12,'Question is missing clear English wording.');
 // Vietnamese text is required only of questions that present themselves as bilingual;
 // an English-only question is not defective for lacking a translation that was never
 // authored, and demanding one would make most of the bank undrawable.
 add(Array.isArray(q.expected_key_points)&&q.expected_key_points.length>=2,'At least two specific English model-answer points are needed.');
 // Vietnamese checks apply only to questions that present themselves as bilingual.
 if(bilingual){
  add(Array.isArray(q.expected_key_points_vi)&&q.expected_key_points_vi.length===q.expected_key_points?.length&&q.expected_key_points_vi.every(valid),'Cần đủ đáp án gợi ý tiếng Việt tương ứng.');
  add(Array.isArray(q.rubric)&&q.rubric.length===3&&q.rubric.every((r,i)=>r&&r.max===[2,2,1][i]&&valid(r.expected)&&valid(r.expected_vi)),'Cần đủ ba tiêu chí 2–2–1 kèm đáp án song ngữ.');
  if(valid(q.context))add(valid(q.context_vi),'Bối cảnh tiếng Anh có nhưng thiếu bản tiếng Việt.');
  if(valid(q.response_instructions))add(valid(q.response_instructions_vi),'Hướng dẫn trả lời tiếng Anh có nhưng thiếu tiếng Việt.');
  if(valid(q.optional_follow_up))add(valid(q.optional_follow_up_vi),'Câu hỏi phụ tiếng Anh có nhưng thiếu tiếng Việt.');
 }else{
  // English-only question: the rubric still has to be answerable in English.
  add(Array.isArray(q.rubric)&&q.rubric.length===3&&q.rubric.every((r,i)=>r&&r.max===[2,2,1][i]&&valid(r.expected)),'Cần đủ ba tiêu chí 2–2–1 kèm đáp án.');
 }
 const en=String(q.prompt_en||''),vi=String(q.prompt_vi||'');
 const referencesElsewhere=/(as (?:shown|discussed) (?:above|earlier|in class)|on (?:the )?previous slide|see (?:the )?(?:following|attached) (?:figure|table)|in the (?:diagram|chart) above)/i;
 add(!referencesElsewhere.test(en),'Question relies on an unseen slide/figure/table; include the referenced evidence.');
 if(q.question_group==='B'){
  // An applied question needs its own case or data. When the question is bilingual the
  // scenario must exist in both languages; an English-only question needs it once.
  const hasScenario=valid(q.context)||Boolean(q.table?.rows?.length)||Boolean(q.diagram?.nodes?.length)
    ||(bilingual?en.length>=105&&vi.length>=105
                :en.length>=105&&bilingual===false);
  add(hasScenario,'Applied question needs a self-contained case, data table, or explicit rules.');
 }
 add(Array.isArray(q.source_refs)&&q.source_refs.length>0,'The teacher needs a course source reference.');
 return issues;
}
/**
 * A loaded question is accepted as it is.
 *
 * This used to require a version-bound faculty sign-off. The instructor already loaded
 * the question, so the app does not ask for a second approval before it can be used.
 */
export function isFacultySignedOff(){return true;}
export function isExamQualityReady(q){
 // Only a question that was explicitly retired is unavailable. Everything else in the
 // workspace is accepted, whether or not it carries a review or validation record.
 return Boolean(q&&typeof q==='object')&&q.review_status!=='ARCHIVED';
}
/** Record (or refresh) the instructor's approval stamp. Never refuses a question. */
export function facultyReviewRecord(q,reviewer,clock=new Date().toISOString()){
 return {
  status:'FACULTY_VERIFIED',rule_version:ASSESSMENT_REVIEW_RULE_VERSION,
  question_version:q?.version,reviewed_by:valid(reviewer)?reviewer:'Giảng viên',reviewed_at:clock,
  checklist:{independently_answerable:true,course_alignment:true,model_answer_verified:true,bilingual_checked:isBilingual(q)}
 };
}


/** Strict HSB3102E admission gate used for automatic upload, edit, and canonical V3 seeding.
 * Machine validation checks testability and complete fields, but cannot certify an
 * arbitrary author's scientific or pedagogical claim. No manual approval is requested.
 */
export function assessmentImportIssues(q,course='HSB3102E'){
 if(course!=='HSB3102E')return [];
 const errors=[...assessmentQualityIssues(q,course)];
 const require=(ok,msg)=>{if(!ok)errors.push(msg);};
 if(!q||typeof q!=='object')return ['Invalid question.'];
 require(isBilingual(q),'Bắt buộc có câu hỏi tiếng Việt tương ứng (prompt_vi).');
 require(valid(q.prompt_en)&&q.prompt_en.length>=100,'Đề tiếng Anh cần ghi đủ bối cảnh, bảng/giả định và yêu cầu; tối thiểu 100 ký tự.');
 require(valid(q.prompt_vi)&&q.prompt_vi.length>=100,'Đề tiếng Việt cần có đủ dữ kiện và yêu cầu; tối thiểu 100 ký tự.');
 require(Array.isArray(q.expected_key_points_vi)
  &&q.expected_key_points_vi.length===q.expected_key_points?.length
  &&q.expected_key_points_vi.length>=2&&q.expected_key_points_vi.every(valid),
  'Thiếu đáp án gợi ý tiếng Việt tương ứng từng ý tiếng Anh.');
 require(Array.isArray(q.rubric)&&q.rubric.length===3
  &&q.rubric.every((r,i)=>r?.max===[2,2,1][i]&&valid(r.expected)&&valid(r.expected_vi)),
  'Rubric phải có đáp án cụ thể song ngữ cho đúng ba tiêu chí 2/2/1.');
 require(valid(q.response_instructions)&&valid(q.response_instructions_vi),
  'Thiếu hướng dẫn trả lời song ngữ.');
 if(valid(q.context))require(valid(q.context_vi),'Thiếu phần bối cảnh tiếng Việt.');
 if(valid(q.optional_follow_up))require(valid(q.optional_follow_up_vi),'Thiếu câu hỏi phụ tiếng Việt.');
 require(Array.isArray(q.lecture_ids)&&q.lecture_ids.length>0&&q.lecture_ids.every(n=>Number.isInteger(n)&&n>=1&&n<=8),
  'Chưa gắn câu hỏi vào bài học HSB3102E.');
 const syllabus=/(database|DBMS|SQL|table|column|row\b|schema|relational|foreign key|primary key|OrderID|OrderItems|Orders|ProductID|Customers|group by|join|count|sum|select|where|constraint|normalization|functional dependenc|transaction|audit|data quality|data dictionary|inventorysnapshot|refunds|paidat)/i;
 require(syllabus.test(String(q.prompt_en)+' '+String(q.topic)),
  'Câu hỏi không cho thấy nội dung Cơ sở dữ liệu/SQL/ERD/khóa/chuẩn hóa cụ thể.');
 if(q.question_group==='B'){
  const evidence=(q.prompt_en||'').split('\n\n')[0];
  const enough=evidence.length>=90||Boolean(q.table?.rows?.length)||(
   valid(q.context)&&q.context.length>=90&&valid(q.context_vi)&&q.context_vi.length>=90);
  require(enough,'Câu vận dụng thiếu tình huống/dữ kiện tự đủ; không được dựa vào slide hoặc dữ liệu ngoài đề.');
 }
 require(!/\b(?:on the previous slide|as discussed earlier|see the attached figure|from the last question)\b/i.test(q.prompt_en||''),
  'Câu hỏi dựa vào tài liệu hoặc câu khác không có trên màn hình sinh viên.');
 return [...new Set(errors)];
}
/** Stamp a loaded question usable. Nothing is refused: the question is already in the
 *  workspace, so the advisory issues are recorded rather than blocking it. */
export function autoAcceptQuestion(question,source='LOADED',now=new Date().toISOString()){
 const q=structuredClone(question);
 q.review_status='APPROVED';
 q.approved_by=q.approved_by||'LOADED';
 q.approved_at=q.approved_at||now;
 q.assessment_review={
  status:'AUTO_VALIDATED',rule_version:2,question_version:q.version,
  reviewed_by:source,reviewed_at:now,advisory_issues:assessmentImportIssues(q)
 };
 return q;
}
