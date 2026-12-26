/* Scoped clear and reset controls (handoff §3).
 * The domain rules run against the shipped demo bank; the Studio and Roulette wiring
 * is checked at source level, like the other UI suites. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as C from '../app/core.js';
import {createBackup,verifyBackup} from '../app/backup.js';

const root=new URL('../',import.meta.url);
const read=p=>readFileSync(new URL(p,root),'utf8');
const appSource=read('app/app.js'),rouletteSource=read('app/roulette.js'),css=read('app/styles.css');
const demo=JSON.parse(read('data/demo-bank.json')).questions;
const count=n=>Number(n).toLocaleString('vi-VN');

const EXAM={id:'exam-a',name:'Lớp A',class_name:'A',lectures:[1,2,3,4,5,6,7,8],difficulty:['standard'],allow_same_lecture:false,allow_reuse:false,integrated:false,time_limit_seconds:120,created_at:'2026-01-01T00:00:00.000Z'};
const student=(id,cls='A')=>({student_id:id,full_name:'Sinh viên '+id,class_name:cls});
function workspace(){
 return {schema_version:1,revision:1,created_at:'2026-01-01T00:00:00.000Z',updated_at:'2026-01-01T00:00:00.000Z',
  settings:{examiner:'Giảng viên',last_backup_export:null,language:'vi',course_id:'DEMO',
   roulette_bag:demo.slice(10).map(q=>q.id),roulette_history:demo.slice(0,6).map((q,i)=>({id:q.id,at:i})),roulette_last:demo[0].id},
  questions:C.clone(demo),students:[],exams:[C.clone(EXAM)],attempts:[],audit:[]};
}
/** One attempt for `studentId`: a locked pair, optionally graded and completed. */
function attempt(state,studentId,{complete=false,absent=false}={}){
 const exam=state.exams.find(e=>e.class_name===state.students.find(x=>x.student_id===studentId).class_name);
 const a=C.createAttempt(state,exam.id,studentId);
 if(absent){a.status='ABSENT';a.revision++;return a;}
 C.drawPair(state,a.id);
 if(complete){
  const [one,two]=C.activeAssignments(a);
  C.saveGrade(state,a.id,one.id,[2,2,1],'',a.revision);C.revealSecond(state,a.id);
  C.saveGrade(state,a.id,two.id,[2,2,1],'',a.revision);C.completeAttempt(state,a.id);
 }
 return state.attempts.find(x=>x.id===a.id);
}
/** Source of one `if(act==='…'){` handler, up to the next handler. */
function handler(source,act){
 const start=source.indexOf(`if(act==='${act}'){`);
 assert.ok(start>=0,`${act} has a handler`);
 const next=source.indexOf('\n if(act===',start+1);
 return next<0?source.slice(start):source.slice(start,next);
}

/* ---------- domain rules ---------- */

test('clearing the question bank keeps every grade readable and passes backup validation',async()=>{
 const s=workspace();
 for(const id of ['S1','S2','S3']){s.students.push(student(id));attempt(s,id,{complete:true});}
 s.students.push(student('S4'));attempt(s,'S4');
 const plan=C.clearQuestionsPlan(s);
 assert.equal(plan.questions,80,'plans to remove the whole bank');
 assert.equal(plan.history,6);assert.equal(plan.bag,70);
 assert.equal(plan.attemptsKept,4,'attempts are reported as kept');
 const result=C.clearQuestions(s,{rollbackChecksum:'sha256:test'});
 assert.deepEqual(result,{removed:80});
 assert.equal(s.questions.length,0,'the bank is empty');
 for(const key of ['roulette_bag','roulette_history','roulette_last'])assert.equal(key in s.settings,false,`${key} is reset with the bank`);
 assert.equal(s.attempts.length,4,'no attempt is touched');
 assert.equal(s.exams.length,1,'no exam is touched');
 assert.equal(C.gradeRows(s).length,5,'the gradebook still lists the three graded attempts');
 assert.equal(s.audit.at(-1).type,'QUESTION_BANK_CLEARED');
 assert.equal(s.audit.at(-1).details.rollback_checksum,'sha256:test','the event carries the rollback snapshot checksum');
 assert.equal(C.clearQuestionsPlan(s).questions,0);
 // An empty bank with graded history is still a valid, restorable workspace.
 const backup=await createBackup(s,{mode:'demo',courseId:'DEMO',appVersion:'test'});
 const restored=await verifyBackup(backup,{mode:'demo',courseId:'DEMO'});
 assert.equal(restored.questions.length,0);assert.equal(restored.attempts.length,4);
});

test('a quick-added question never blocks backups or the rollback snapshot (regression)',async()=>{
 // Found in browser testing: quick-add marks a question APPROVED without a source
 // reference, and backup validation used to demand one, so "Đặt lại kỳ thi", backup
 // export and restore all failed with "Invalid question …" after a quick-add.
 const s=workspace();
 s.questions.push(C.quickQuestionFromText('Sự khác nhau giữa dữ liệu và thông tin là gì?',{examiner:'Giảng viên'}));
 s.students.push(student('A1'));attempt(s,'A1',{complete:true});
 const quick=s.questions.at(-1);
 assert.equal(quick.review_status,'APPROVED');assert.deepEqual(quick.source_refs,[]);
 const backup=await createBackup(s,{mode:'demo',courseId:'DEMO',appVersion:'test'});
 const restored=await verifyBackup(backup,{mode:'demo',courseId:'DEMO'});
 assert.equal(restored.questions.length,81,'the quick-added question travels with the backup');
 // An approved question with no oral prompt at all is still refused.
 const broken=C.clone(s);broken.questions.push({...C.blankQuestion(),id:'Q-empty',review_status:'APPROVED'});
 await assert.rejects(()=>createBackup(broken,{mode:'demo',courseId:'DEMO'}),/Invalid question Q-empty/);
});

test('a roster clear removes only students without attempts, for one class or the whole course',()=>{
 const s=workspace();
 for(const id of ['A1','A2','A3','A4'])s.students.push(student(id));
 s.students.push(student('B1','B'),student('B2','B'));
 s.exams.push({...C.clone(EXAM),id:'exam-b',name:'Lớp B',class_name:'B'});
 attempt(s,'A1',{complete:true});attempt(s,'A2');attempt(s,'B2',{absent:true});
 const all=C.clearStudentsPlan(s);
 assert.deepEqual(all.ids.sort(),['A3','A4','B1'],'only students without any attempt are removable');
 assert.equal(all.kept,3,'completed, unfinished and absent attempts all protect their student');
 assert.equal(all.total,6);
 const classA=C.clearStudentsPlan(s,{className:'A'});
 assert.deepEqual(classA.ids.sort(),['A3','A4'],'the scope limits the removal to one class');
 assert.equal(classA.kept,2);
 assert.deepEqual(C.clearStudents(s,{className:'A'}),{removed:2,kept:2});
 assert.deepEqual(s.students.map(x=>x.student_id).sort(),['A1','A2','B1','B2']);
 assert.equal(s.attempts.length,3,'attempts are never removed by a roster clear');
 assert.deepEqual(s.audit.at(-1).details,{class_name:'A',removed:2,kept_for_grades:2,rollback_checksum:null});
 C.validateBackupState(s,'demo'); // every attempt still finds its student
 C.clearStudents(s);
 assert.deepEqual(s.students.map(x=>x.student_id).sort(),['A1','A2','B2'],'a second clear still protects the graded students');
 assert.equal(s.exams.length,2,'exams are kept');
});

test('resetting the draw history forgets the draws and keeps every question and grade',()=>{
 const s=workspace();s.students.push(student('A1'));attempt(s,'A1',{complete:true});
 const plan=C.resetDrawHistoryPlan(s);
 assert.deepEqual(plan,{history:6,bag:70,cycle:true,last:true});
 assert.deepEqual(C.resetDrawHistory(s),{removed:6});
 for(const key of ['roulette_bag','roulette_history','roulette_last'])assert.equal(key in s.settings,false);
 assert.equal(s.questions.length,80);assert.equal(s.attempts.length,1);
 assert.equal(s.audit.at(-1).type,'DRAW_HISTORY_RESET');
 assert.deepEqual(C.resetDrawHistoryPlan(s),{history:0,bag:0,cycle:false,last:false});
});

test('an exam reset removes unfinished attempts only, until completed grades are included explicitly',()=>{
 const s=workspace();
 s.exams.push({...C.clone(EXAM),id:'exam-b',name:'Lớp B',class_name:'B'});
 for(const id of ['A1','A2','A3','A4'])s.students.push(student(id));
 s.students.push(student('B1','B'));
 attempt(s,'A1',{complete:true});attempt(s,'A2',{complete:true});attempt(s,'A3');attempt(s,'A4',{absent:true});
 attempt(s,'B1');
 const plan=C.resetExamPlan(s,EXAM.id);
 assert.deepEqual(plan,{examId:'exam-a',unfinished:1,completed:2,absent:1});
 assert.deepEqual(C.resetExam(s,EXAM.id),{removed:1},'the unfinished attempt goes, the records stay');
 assert.deepEqual(s.attempts.map(a=>a.student_id).sort(),['A1','A2','A4','B1']);
 assert.equal(s.exams.length,2,'the exam itself is kept');
 assert.equal(s.audit.at(-1).details.completed_removed,0);
 assert.deepEqual(C.resetExam(s,EXAM.id,{includeCompleted:true,rollbackChecksum:'sha256:x'}),{removed:3});
 assert.deepEqual(s.attempts.map(a=>a.student_id),['B1'],'another exam is never touched');
 assert.equal(s.audit.at(-1).details.completed_removed,2,'the event records that grades were removed');
 assert.equal(s.audit.at(-1).details.absent_removed,1);
 assert.throws(()=>C.resetExam(s,'missing'),/Không tìm thấy đợt thi\./);
});

test('a roster import can replace the classes it covers, in one transaction',()=>{
 const build=()=>{const s=workspace();
  s.students.push(student('A1'),student('A2'),student('A3'),student('B1','B'));
  attempt(s,'A2',{complete:true});return s;};
 const rows=[student('A3'),student('A4')];
 const s=build();
 const result=C.mergeStudents(s,rows,{replaceClasses:['A']});
 assert.deepEqual(result,{added:1,updated:0,skipped:1,removed:1,kept:1},'A4 is added, A3 is unchanged, A1 is removed and A2 is protected');
 assert.deepEqual(s.students.map(x=>x.student_id).sort(),['A2','A3','A4','B1'],'A1 is gone, A2 is protected, B1 is out of scope');
 assert.equal(s.attempts.length,1);C.validateBackupState(s,'demo');
 assert.equal(s.audit.at(-1).details.removed,1);
 // A row that fails validation aborts the whole import before anything is removed.
 const broken=build();
 assert.throws(()=>C.mergeStudents(broken,[student('A9'),student('A9')],{replaceClasses:['A']}),/Duplicate student ID within import/);
 assert.equal(broken.students.length,4,'nothing was removed when the import failed');
 // Without the option the call keeps its historical shape and behaviour.
 const plain=build();
 assert.deepEqual(C.mergeStudents(plain,rows),{added:1,updated:0,skipped:1});
 assert.equal(plain.students.length,5);
});

/* ---------- Studio wiring ---------- */

test('Studio exposes each scoped delete action once, where the instructor needs it',()=>{
 for(const act of ['clear-questions','confirm-clear-questions','clear-students','confirm-clear-students','reset-draw-history','confirm-reset-draw-history','reset-exam','confirm-reset-exam'])
  assert.equal((appSource.match(new RegExp(`act==='${act}'`,'g'))||[]).length,1,`${act}: exactly one handler`);
 assert.match(appSource,/btn\(tr\('Xóa toàn bộ câu hỏi'\),'clear-questions','','danger'\)/,'the bank page has the clear button beside its import controls');
 assert.match(appSource,/btn\(tr\('Xóa toàn bộ sinh viên'\),'clear-students','','danger'\)/,'the roster page has the clear button beside its import controls');
 assert.match(appSource,/btn\(tr\('Đặt lại kỳ thi'\),'reset-exam','','small danger'\)/,'the exam room can reset the selected exam');
 // The settings page gathers all five actions in one visible area.
 const zone=appSource.slice(appSource.indexOf('function dangerZoneHTML(){'),appSource.indexOf('function backupView(){'));
 const order=['clear-questions','clear-students','reset-draw-history','reset-exam','reset-workspace'].map(act=>zone.indexOf(`'${act}'`));
 assert.ok(order.every(i=>i>=0)&&order.every((i,k)=>k===0||i>order[k-1]),'the delete area lists the five actions from the smallest to the largest scope');
 assert.match(zone,/v12-danger-zone/);assert.match(zone,/Làm trống học phần/);assert.match(zone,/Xóa tất cả thông tin/);
 for(const plan of ['clearQuestionsPlan','clearStudentsPlan','resetDrawHistoryPlan','resetExamPlan'])assert.ok(zone.includes(`C.${plan}(S`),`${plan} supplies the live record counts`);
 assert.match(appSource,/\$\{dangerZoneHTML\(\)\}<section class="panel m-panel" data-reveal="backup-storage">/,'the delete area sits on the settings page');
 assert.doesNotMatch(appSource,/btn\('Làm trống dữ liệu','reset-workspace'/,'the old hidden wipe button is gone');
 assert.match(appSource,/btn\(tr\('Làm trống học phần'\),'reset-workspace','','danger',empty\)/,'the full wipe lives in the delete area');
 assert.equal(/\bconfirm\(/.test(appSource),false,'confirmation stays inside app dialogs');
 for(const [type,label] of [['QUESTION_BANK_CLEARED','Xóa toàn bộ câu hỏi'],['ROSTER_CLEARED','Xóa danh sách sinh viên'],['DRAW_HISTORY_RESET','Đặt lại lịch sử quay'],['EXAM_RESET','Đặt lại kỳ thi']])
  assert.ok(appSource.includes(`${type}:'${label}'`),`${type} has a readable audit label`);
});

test('record-deleting confirmations download a rollback snapshot before the single write',()=>{
 for(const act of ['confirm-clear-questions','confirm-clear-students','confirm-reset-exam']){
  const src=handler(appSource,act);
  const rollback=src.indexOf('await rollbackThen('),write=src.indexOf('write(s=>');
  assert.ok(rollback>=0&&write>rollback,`${act}: the snapshot is requested before the transaction`);
  assert.match(src,/if\(busy\)return;/,`${act}: never starts while another write is running`);
 }
 const helper=appSource.slice(appSource.indexOf('async function rollbackThen('),appSource.indexOf('let _rollDTO=null;'));
 const flush=helper.indexOf('await flushFeedback();'),readState=helper.indexOf('const current=await read();'),snapshot=helper.indexOf('await createRollbackSnapshot(current,{mode,courseId:COURSE_ID,appVersion:APP_VERSION,reason})'),apply=helper.indexOf('return apply(rollback.checksum);');
 assert.ok(0<=flush&&flush<readState&&readState<snapshot&&snapshot<apply,'pending feedback is saved, then the live state is snapshotted, then the change applies');
 assert.match(helper,/Rollback_\$\{label\}_/,'the snapshot is downloaded under a resolvable name');
 const clear=handler(appSource,'confirm-clear-questions');
 assert.match(clear,/C\.clearQuestions\(s,\{rollbackChecksum:checksum\}\);selected\.clear\(\);filter\.page=0;/,'the bank clear also drops the stale selection in the same transaction');
 const roster=handler(appSource,'confirm-clear-students');
 assert.match(roster,/if\(studentId&&!S\.students\.some\(s=>s\.student_id===studentId\)\)\{studentId='';attemptId='';\}/,'a removed student cannot stay selected');
 const exam=handler(appSource,'confirm-reset-exam');
 assert.match(exam,/includeCompleted,rollbackChecksum:checksum/);
 assert.match(handler(appSource,'reset-exam'),/id="reset-exam-all"/,'completed grades are an explicit opt-in');
 assert.match(exam,/toUpperCase\(\)==='XOA'/,'removing grades requires the typed word');
});

test('the scoped delete dialogs state the scope and the counts, and dispatch without delaying other actions',()=>{
 const questions=handler(appSource,'clear-questions');
 assert.match(questions,/Giữ nguyên:/,'the dialog says what survives');
 assert.match(questions,/Mỗi lượt thi đã lưu bản sao riêng của câu hỏi/);
 const roster=handler(appSource,'clear-students');
 assert.match(roster,/name="clear-students-scope"/,'the roster clear asks for one class or the whole course');
 assert.match(roster,/giữ lại vì đã có lượt thi/,'each scope shows how many students are protected');
 assert.match(roster,/b\.disabled=!n;/,'a scope with nothing to remove cannot be confirmed');
 const history=handler(appSource,'reset-draw-history');
 assert.doesNotMatch(history,/rollbackThen|createRollbackSnapshot/,'the history reset touches no records, so it needs no snapshot');
 // action() hands over synchronously: an `await` before the projector action would
 // lose the user gesture and get the projector popup blocked.
 const actionStart=appSource.indexOf('async function action(act,el){');
 const dispatch=appSource.indexOf('if(SCOPED_DELETE_ACTS.has(act))return scopedDeleteAction(act,el);',actionStart);
 assert.ok(dispatch>actionStart&&dispatch<actionStart+120,'the dispatch is the first statement of action()');
});

test('both importers offer append or replace, and a replace validates before it removes anything',()=>{
 // Question bank
 assert.match(appSource,/option value="append">Thêm vào ngân hàng hiện có<\/option><option value="replace">Thay thế toàn bộ ngân hàng hiện có/);
 assert.match(appSource,/id="import-replace-note" hidden>Xóa <b>\$\{S\.questions\.length/,'the replace note states how many questions go');
 const bank=handler(appSource,'confirm-import-bank');
 const ready=bank.indexOf('const ready=qs.filter(q=>C.validateQuestion(q,false).length===0);'),guard=bank.indexOf("C.assert(ready.length,'File không có câu hỏi hợp lệ"),rollback=bank.indexOf('await rollbackThen('),clear=bank.indexOf('C.clearQuestions(s,{rollbackChecksum:checksum});'),insert=bank.indexOf('s.questions.push(');
 assert.ok(0<=ready&&ready<guard&&guard<rollback&&rollback<clear&&clear<insert,'validate, then refuse an empty file, then snapshot, then clear and insert in one write');
 assert.match(bank,/replaced_bank:true/,'the audit event marks a replacement');
 // Roster
 assert.match(appSource,/option value="replace">Thay thế danh sách cũ của các lớp trong file/);
 const roster=handler(appSource,'confirm-import-students');
 assert.match(roster,/replaceClasses:\[\.\.\.new Set\(students\.map\(s=>s\.class_name\)\)\]/,'only the classes present in the file are replaced');
 assert.match(roster,/await rollbackThen\('BeforeRosterReplace'/);
 assert.ok(roster.indexOf('C.assert(Array.isArray(students)&&students.length')<roster.indexOf('await rollbackThen('),'validation precedes the snapshot');
});

/* ---------- Roulette wiring and styles ---------- */

test('the roulette page can clear its bank, reset its draw history and replace on import',()=>{
 const first=rouletteSource.indexOf('await transact(s=>{'),reels=rouletteSource.indexOf('await animateReels(');
 assert.ok(first>=0&&reels>first,'the spin still commits before the reels move');
 const importBtn=rouletteSource.indexOf('data-act="import-bank"'),exportBtn=rouletteSource.indexOf('data-act="download-bank"'),clearBtn=rouletteSource.indexOf('data-act="clear-bank"');
 assert.ok(0<=importBtn&&importBtn<exportBtn&&exportBtn<clearBtn,'the clear button sits in the import/export group');
 assert.match(rouletteSource.slice(clearBtn,clearBtn+260),/aria-label="\$\{tr\('Xóa toàn bộ câu hỏi'\)\}"/,'the compact button keeps the full accessible name');
 const cycle=rouletteSource.indexOf('data-act="reset-cycle"'),history=rouletteSource.indexOf('data-act="reset-history"');
 assert.ok(0<=cycle&&history>cycle&&history-cycle<260,'the history reset sits beside the cycle reset');
 for(const act of ['clear-bank','confirm-clear-bank','reset-history','confirm-reset-history'])
  assert.equal((rouletteSource.match(new RegExp(`act==='${act}'`,'g'))||[]).length,1,`${act}: exactly one handler`);
 const confirm=handler(rouletteSource,'confirm-clear-bank');
 assert.ok(confirm.indexOf('await createRollbackSnapshot(current,')<confirm.indexOf('await transact(s=>C.clearQuestions(s,{rollbackChecksum:rollback.checksum}));'),'the snapshot precedes the clearing transaction');
 assert.match(handler(rouletteSource,'clear-bank'),/if\(busy\)return;/,'the reels are never detached mid-spin');
 for(const act of ['confirm-clear-bank','confirm-reset-history'])
  assert.match(handler(rouletteSource,act),/dialog\.close\(\);await refresh\(\);render\(\);/,`${act}: the dialog closes once the change is written`);
 assert.match(rouletteSource,/dialog\.importReplaceQuestions=validAll;/,'the replace mode keeps the validated file questions');
 const replace=handler(rouletteSource,'confirm-import-bank');
 assert.ok(replace.indexOf('await createRollbackSnapshot(current,')<replace.indexOf('C.clearQuestions(s,{rollbackChecksum:rollback.checksum});'),'a replace import snapshots first');
 assert.match(rouletteSource,/mergeIntoBag\(s\.settings\.roulette_bag,addedIds\)/,'imported ids merge into the running cycle at random spots');
});

test('the delete area and danger controls use design tokens and keep danger for these actions',()=>{
 for(const selector of ['.v12-danger-zone.panel{','.v12-danger-list{','.v12-danger-list>li.is-total{','.rq-btn.rq-btn-danger{','.rq-link.rq-link-danger{'])
  assert.ok(css.includes(selector),`${selector} is styled`);
 const rules=['.v12-danger-list','.v12-danger-zone','.rq-btn.rq-btn-danger','.rq-link.rq-link-danger'];
 for(const rule of rules){
  for(const match of css.matchAll(new RegExp(`[^}\\n]*${rule.replace(/\./g,'\\.')}[^{]*\\{([^}]*)\\}`,'g')))
   assert.doesNotMatch(match[1],/#[0-9a-fA-F]{3,8}\b/,`${rule} uses tokens, not literal colours`);
 }
 assert.match(css,/\.v12-danger-zone \.v12-card-head h2\{background:var\(--danger\)\}/,'the delete area heading carries the danger colour');
 assert.match(css,/\.v12-danger-list>li\{display:flex;flex-wrap:wrap/,'rows wrap on narrow screens');
});
