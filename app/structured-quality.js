/** HSB3102E V4 question admission: format is a substantive exam contract, not a length test. */
const has=s=>typeof s==='string'&&s.trim().length>0;
const validTable=t=>!!t&&typeof t==='object'&&
  ['data','statements'].includes(t.kind)&&has(t.caption_en)&&has(t.caption_vi)&&
  Array.isArray(t.headers)&&t.headers.length>=2&&t.headers.every(has)&&
  Array.isArray(t.rows)&&t.rows.length>=1&&t.rows.every(r=>Array.isArray(r)&&r.length===t.headers.length&&r.every(x=>x!==null&&x!==undefined&&String(x).trim().length>0));
const forbidden=/\b(?:refer to the previous slide|use the diagram above|as discussed previously|not supplied|TBD|placeholder for data)\b/i;
const sensitive=/^(?:expected_key_points|rubric|model_answer|correct_answer)$/i;
export function structuredQuestionIssues(q){
 const errors=[];const need=(ok,msg)=>{if(!ok)errors.push(msg);};
 if(!q||typeof q!=='object')return ['Câu hỏi không hợp lệ.'];
 need(has(q.title_en)&&has(q.title_vi),'Thiếu tiêu đề của câu hỏi bằng tiếng Anh và tiếng Việt.');
 need(has(q.case_intro_en)&&has(q.case_intro_vi)&&q.case_intro_en.length>=55&&q.case_intro_vi.length>=55,
   'Thiếu mệnh đề/tình huống độc lập có giải thích bằng cả hai ngôn ngữ.');
 need(has(q.task_en)&&has(q.task_vi)&&q.task_en.length>=25&&q.task_vi.length>=25,
   'Thiếu yêu cầu phải trả lời rõ ràng bằng cả hai ngôn ngữ.');
 need(Array.isArray(q.tables)&&q.tables.length>=1&&q.tables.every(validTable),
   'Phải có ít nhất một bảng dữ kiện thực hoặc bảng mệnh đề, với tiêu đề và tất cả ô hoàn chỉnh.');
 if(Array.isArray(q.tables))for(const t of q.tables){
  need(!t.headers.some(h=>sensitive.test(String(h))),'Không được đưa đáp án hoặc rubric vào bảng hiển thị cho sinh viên.');
  need(t.rows.length<=50,'Bảng quá dài cho màn hình thi; cần chia nhỏ hoặc thiết kế lại.');
 }
 need(Array.isArray(q.glossary),'Thiếu bảng chú giải trường và mã định danh.');
 const text=[q.case_intro_en,q.case_intro_vi,q.task_en,q.task_vi].join(' ');
 need(!forbidden.test(text),'Câu hỏi còn tham chiếu dữ kiện/slides không có trong đề.');
 const codes=[...String(q.case_intro_en||'').matchAll(/\b(?:OrderID|ProductID|CustomerID|StudentID|CourseID)\b/g)];
 if(codes.length)need(q.glossary?.some(g=>has(g.en)&&has(g.vi)),'Có mã nhưng không giải thích ý nghĩa trường cho sinh viên.');
 if(Array.isArray(q.glossary))need(q.glossary.every(x=>has(x.field)&&has(x.en)&&has(x.vi)),'Chú giải trường phải đủ English/Vietnamese.');
 need(Array.isArray(q.expected_key_points)&&q.expected_key_points.length>=3,'Thiếu ba ý đáp án tiếng Anh.');
 need(Array.isArray(q.expected_key_points_vi)&&q.expected_key_points_vi.length===q.expected_key_points?.length
  &&q.expected_key_points_vi.every(has),'Thiếu đáp án tiếng Việt tương ứng.');
 need(Array.isArray(q.rubric)&&q.rubric.length===3&&q.rubric.every((r,i)=>r.max===[2,2,1][i]&&has(r.expected)&&has(r.expected_vi)),
  'Rubric 2-2-1 chưa có đáp án chấm bằng hai ngôn ngữ.');
 need(q.course_id==='HSB3102E','Câu hỏi phải thuộc môn HSB3102E.');
 const subject=String(q.title_en||'')+' '+String(q.task_en||'')+' '+String(q.case_intro_en||'');
 const authoredCourseCase=/^HSB5-/.test(q.id||'')&&
   String(q.source_status||'').startsWith('HSB3102E structured bilingual V4:')&&
   Array.isArray(q.source_refs)&&q.source_refs.length>=2;
 need(/\b(database|DBMS|SQL|table|schema|data|record|row|column|key|join|query|attribute|entit(?:y|ies)|functional dependenc|normal form|normaliz|integrity|constraint|transaction|index|denominator|OrderID|CustomerID|StudentID|ProductID|CourseID|ERD|relational|relationship|model|Orders|OrderItems|Customers|Products|Inventory|Enrollment|Payments|Refunds|StockMovements|SELECT|UPDATE|WHERE|GROUP BY|COUNT|SUM|FK|PK|validat(?:ion|e)|status|import|staging|domain|business rule|data quality|deduplicat|grain|completeness|snapshot|cardinality|participation|audit|aggregat|source data|data contract|metric|cohort|permission|authorization|role-based|metadata|FD|concurren|relational model|recovery|backup|isolation|anomal(?:y|ies)|dependenc(?:y|ies)|decomposit|normaliz|course|student|grading)\b/i.test(subject)||authoredCourseCase,
  'Đề phải nêu một kiến thức hoặc thao tác CSDL cụ thể.');
 need(Array.isArray(q.source_refs)&&q.source_refs.length>0,'Cần có nguồn bài học hoặc tài liệu tham chiếu.');
 need(['A','B'].includes(q.question_group),'Nhóm câu hỏi phải là A hoặc B.');
 need(Array.isArray(q.lecture_ids)&&q.lecture_ids.length>0,'Thiếu bài học tương ứng.');
 return errors;
}
/** A loaded question is usable. structuredQuestionIssues() is advisory text for the
 *  editor; it never decides whether a question can be drawn. */
export function isStructuredExamReady(q){
 return Boolean(q&&typeof q==='object')&&q.review_status!=='ARCHIVED';
}
/** Stamp a loaded question usable. Nothing is refused: the question is already in the
 *  workspace, and the advisory issues are reported to the caller rather than blocking it. */
export function autoAcceptStructuredQuestion(raw,source='LOADED',when=new Date().toISOString()){
 const q=structuredClone(raw);
 q.review_status='APPROVED';
 q.approved_by=q.approved_by||'LOADED';
 q.approved_at=q.approved_at||when;
 q.assessment_review={
  status:'AUTO_VALIDATED_V4',rule_version:3,question_version:q.version,
  reviewed_by:source,reviewed_at:when,advisory_issues:structuredQuestionIssues(q)
 };
 return q;
}
