import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {deflateRawSync} from 'node:zlib';
import * as C from '../app/core.js';
import {usableQuestions} from '../app/roulette-core.js';
import {readXlsxRows} from '../app/xlsx.js';

function zip(files){
 const locals=[],centrals=[];let offset=0;
 for(const [name,text] of Object.entries(files)){
  const data=Buffer.from(text),comp=deflateRawSync(data),n=Buffer.from(name);
  const local=Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50,0);local.writeUInt16LE(20,4);local.writeUInt16LE(0x0800,6);local.writeUInt16LE(8,8);
  local.writeUInt32LE(comp.length,18);local.writeUInt32LE(data.length,22);local.writeUInt16LE(n.length,26);
  const central=Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50,0);central.writeUInt16LE(20,4);central.writeUInt16LE(20,6);central.writeUInt16LE(0x0800,8);central.writeUInt16LE(8,10);
  central.writeUInt32LE(comp.length,20);central.writeUInt32LE(data.length,24);central.writeUInt16LE(n.length,28);central.writeUInt32LE(offset,42);
  locals.push(local,n,comp);centrals.push(central,n);offset+=local.length+n.length+comp.length;
 }
 const cdSize=centrals.reduce((n,b)=>n+b.length,0),end=Buffer.alloc(22);
 end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(Object.keys(files).length,8);end.writeUInt16LE(Object.keys(files).length,10);
 end.writeUInt32LE(cdSize,12);end.writeUInt32LE(offset,16);
 return new Uint8Array(Buffer.concat([...locals,...centrals,end]));
}
const head='<?xml version="1.0" encoding="UTF-8"?>';
const inline=(ref,value)=>`<c r="${ref}" t="inlineStr"><is><t>${value}</t></is></c>`;
function gradesXlsx(){
 const headers=['Semester','Grade ID','Enrollment ID','Student','Student Code','Student Name','Student Date of Birth','Gender','Course','Course Class'];
 const headerXML=headers.map((v,i)=>`<c r="${String.fromCharCode(65+i)}1" t="s"><v>${i}</v></c>`).join('');
 const row2=['Sem261','4100000000000000001','4100000000000000002','00012345 - NGUYỄN VĂN AN','00012345','NGUYỄN VĂN AN',null,null,'DEMO','DEMO/CLASS-A']
  .map((v,i)=>v===null?'':i===4?inline(`E2`,v):i===8?'<c r="I2" t="s"><v>10</v></c>':inline(`${String.fromCharCode(65+i)}2`,v)).join('');
 const row3=['Sem261','4100000000000000003','4100000000000000004','00067890 - TRẦN THỊ BÌNH','00067890','TRẦN THỊ BÌNH',39329,null,'DEMO','DEMO/CLASS-A']
  .map((v,i)=>v===null?'':i===4?inline('E3',v):i===6?'<c r="G3" t="n"><v>38662.0</v></c>':i===8?'<c r="I3" t="s"><v>10</v></c>':inline(`${String.fromCharCode(65+i)}3`,v)).join('');
 return zip({
  '[Content_Types].xml':head+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>',
  'xl/workbook.xml':head+'<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Grades" sheetId="1" r:id="rId1"/></sheets></workbook>',
  'xl/_rels/workbook.xml.rels':head+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
  'xl/sharedStrings.xml':head+`<sst count="11" uniqueCount="11">${[...headers,'DEMO','DEMO/CLASS-A'].map(v=>`<si><t>${v}</t></si>`).join('')}</sst>`,
  'xl/worksheets/sheet1.xml':head+`<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1">${headerXML}</row><row r="2">${row2}</row><row r="3">${row3}</row></sheetData></worksheet>`
 });
}
test('XLSX roster: deflated ZIP, shared strings, inline strings and numeric cells are read as text',async()=>{
 const rows=await readXlsxRows(gradesXlsx());
 assert.equal(rows.length,3);
 assert.equal(rows[0][4],'Student Code');
 assert.equal(rows[1][4],'00012345');
 assert.equal(rows[1][9],'DEMO/CLASS-A');
 assert.equal(rows[2][6],'38662.0');
 assert.equal(rows[1][6],'');
 const p=C.parseStudentsRows(rows);
 assert.equal(p.format,'grades-lecturer');
 assert.deepEqual(p.students,[
  {student_id:'00012345',full_name:'NGUYỄN VĂN AN',class_name:'DEMO/CLASS-A'},
  {student_id:'00067890',full_name:'TRẦN THỊ BÌNH',class_name:'DEMO/CLASS-A'}
 ]);
 assert.equal(p.errors.length,0);
});
test('Legacy binary .xls is rejected with a conversion hint',async()=>{
 await assert.rejects(()=>readXlsxRows(new Uint8Array([0xd0,0xcf,0x11,0xe0,0,0,0,0])),/\.xlsx hoặc \.csv/);
});
test('Question template imports cleanly through both CSV and spreadsheet rows',async()=>{
 const rows=C.questionTemplateRows();
 assert.deepEqual(rows[0],C.QUESTION_TEMPLATE_HEADERS);
 assert.equal(rows.length,3);
 const fromRows=C.parseBankRows(rows,'template.xlsx');
 assert.equal(fromRows.errors.length,0);
 assert.deepEqual(fromRows.questions.map(q=>q.question_group),['A','B']);
 assert.equal(fromRows.questions[0].rubric.length,3);
 assert.equal(fromRows.questions[0].review_status,'DRAFT');
 const fromCSV=C.parseBank(C.toCSV(rows),'template.csv');
 assert.equal(fromCSV.errors.length,0);
 assert.equal(fromCSV.questions[1].time_limit_seconds,120);
});
test('Import wiring accepts .xlsx for rosters and questions and exposes the template',()=>{
 const js=readFileSync(new URL('../app/app.js',import.meta.url),'utf8');
 assert(js.includes("pickFile('.csv,.xlsx'"));
 assert(js.includes("pickFile('.json,.csv,.xlsx'"));
 assert(js.includes('C.parseBankRows(await spreadsheetRows(file)'));
 assert(js.includes("btn(tr('Tải mẫu nhập'),'question-template')"));
 assert(js.includes("act==='question-template-xlsx'"));
});
test('Vietnamese simple CSV (ID, Chủ đề, STT chủ đề, Câu hỏi, Đáp án kỳ vọng) imports cleanly with zero errors',()=>{
 const csv='\uFEFFID,Chủ đề,STT chủ đề,Câu hỏi,Đáp án kỳ vọng\r\n'
  +'1,Nguyên lý và ứng dụng truyền thông,1,Truyền thông máy tính là gì?,"Quá trình trao đổi dữ liệu, thông tin hoặc chỉ dẫn giữa các thiết bị."\r\n'
  +'2,Phân loại mạng,1,LAN là viết tắt của gì?,"Local Area Network; khu vực cục bộ như nhà hoặc văn phòng."\r\n'
  +'3,API và ứng dụng AI,1,"Một API trả nhiệt độ 20,1 nhưng thiếu đơn vị. Agent nên làm gì?",Báo thiếu đơn vị hoặc xác minh từ nguồn trước khi diễn giải.\r\n';
 const parsed=C.parseBank(csv,'HSB2005_Bai5.csv');
 assert.equal(parsed.questions.length,3);
 assert.equal(parsed.errors.length,0);
 for(const q of parsed.questions){
  assert.deepEqual(C.validateQuestion(q,false),[]);
  assert.deepEqual(C.validateQuestion(q,true),[]);
  assert.ok(q.prompt_vi.length>5);
  assert.ok(q.prompt_en.length>5);
  assert.equal(q.expected_key_points_vi.length,1);
  assert.equal(q.expected_key_points.length,1);
  assert.deepEqual(q.lecture_ids,[1]);
 }
 assert.equal(parsed.questions[0].topic_vi,'Nguyên lý và ứng dụng truyền thông');
 assert.equal(parsed.questions[0].source_refs[0].location,'Dòng 2 · STT 1');
 assert.equal(usableQuestions({questions:parsed.questions}).length,3);
 const groups=C.groupQuestionsBy(parsed.questions,'topic');
 assert.equal(groups.length,3);
});
test('Semicolon-delimited Vietnamese CSV and numeric Excel cells parse cleanly',()=>{
 const semi='\uFEFFMã;Chủ đề;Nội dung;Đáp án;Mức độ;Thời gian\r\n'
  +'101;Bảo mật;Xác thực hai yếu tố là gì?;Dùng hai yếu tố độc lập;Nâng cao;150\r\n';
 const p1=C.parseBank(semi,'semi.csv');
 assert.equal(p1.questions.length,1);
 assert.equal(p1.errors.length,0);
 assert.equal(p1.questions[0].id,'101');
 assert.equal(p1.questions[0].difficulty_band,'stretch');
 assert.equal(p1.questions[0].time_limit_seconds,150);
 const p2=C.parseBankRows([
  ['ID','Chủ đề','Câu hỏi','Đáp án kỳ vọng','Bài','Thời gian'],
  [1,'Cơ bản','Khóa chính dùng để làm gì?','Định danh duy nhất mỗi bản ghi',2,90]
 ],'excel.xlsx');
 assert.equal(p2.questions.length,1);
 assert.equal(p2.errors.length,0);
 assert.equal(p2.questions[0].id,'1');
 assert.deepEqual(p2.questions[0].lecture_ids,[2]);
 assert.equal(p2.questions[0].time_limit_seconds,90);
});
test('Attached HSB2005_Bai5_200_cau_hoi CSV parses all 200 questions cleanly and is usable everywhere',()=>{
 const raw=readFileSync(new URL('../public/assets/aistudio/HSB2005_Bai5_200_cau_hoi_5d61a589.csv',import.meta.url),'utf8');
 const parsed=C.parseBank(raw,'HSB2005_Bai5_200_cau_hoi.csv');
 assert.equal(parsed.questions.length,200);
 assert.equal(parsed.errors.length,0);
 assert.equal(usableQuestions({questions:parsed.questions}).length,200);
 const topics=C.groupQuestionsBy(parsed.questions,'topic');
 assert.equal(topics.length,9);
 assert.equal(topics.reduce((n,g)=>n+g.items.length,0),200);
  for(const q of parsed.questions){
  assert.deepEqual(C.validateQuestion(q,false),[]);
  assert.deepEqual(C.validateQuestion(q,true),[]);
  const ans=C.questionAnswers(q);
  assert.equal(ans.length,1);
  assert.ok(ans[0].vi.length>0);
  assert.equal(ans[0].en,'');
 }
 const sampleQ=parsed.questions[0];
 const attempt={
  status:'IN_PROGRESS',visible_slot:1,attempt_no:1,
  student_snapshot:{full_name:'Test',student_id:'SV1'},
  assignments:[{slot:1,active:true,exposed_at:C.now(),snapshot:sampleQ,timer:{remaining:120,end_at:null}}]
 };
 const dto=C.publicProjection(attempt,'vi');
 assert.equal(dto.type,'question');
 assert.equal(dto.expected_key_points,undefined);
 assert.equal(dto.expected_key_points_vi,undefined);
 assert.equal(dto.rubric,undefined);
 assert.ok(!JSON.stringify(dto).includes(sampleQ.expected_key_points_vi[0]));
});
test('CSV and JSON banks WITHOUT answers import cleanly, pass validation, and stay usable',()=>{
 const csvNoAns='\uFEFFID,Chủ đề,Câu hỏi\r\n'
  +'10,Mạng máy tính,LAN là gì?\r\n'
  +'11,Bảo mật,Tường lửa dùng để làm gì?\r\n';
 const pCsv=C.parseBank(csvNoAns,'no_answers.csv');
 assert.equal(pCsv.questions.length,2);
 assert.equal(pCsv.errors.length,0);
 assert.equal(usableQuestions({questions:pCsv.questions}).length,2);
 for(const q of pCsv.questions){
  assert.deepEqual(C.validateQuestion(q,false),[]);
  assert.deepEqual(C.validateQuestion(q,true),[]);
  assert.deepEqual(C.questionAnswers(q),[]);
 }
 const jsonNoAns=JSON.stringify({questions:[
  {id:'J-1',prompt_vi:'Hệ điều hành có chức năng gì?'},
  {id:'J-2',prompt_vi:'Khóa ngoại là gì?',expected_key_points_vi:['Liên kết giữa hai bảng.']}
 ]});
 const pJson=C.parseBank(jsonNoAns,'no_answers.json');
 assert.equal(pJson.questions.length,2);
 assert.equal(pJson.errors.length,0);
 assert.equal(usableQuestions({questions:pJson.questions}).length,2);
 assert.deepEqual(C.questionAnswers(pJson.questions[0]),[]);
 assert.deepEqual(C.questionAnswers(pJson.questions[1]),[{vi:'Liên kết giữa hai bảng.',en:''}]);
 for(const q of pJson.questions){
  assert.deepEqual(C.validateQuestion(q,false),[]);
  assert.deepEqual(C.validateQuestion(q,true),[]);
 }
});
test('questionAnswers deduplicates identical VI/EN pairs and falls back to rubric criteria',()=>{
 assert.deepEqual(
  C.questionAnswers({expected_key_points_vi:['Cùng nội dung'],expected_key_points:['Cùng nội dung']}),
  [{vi:'Cùng nội dung',en:''}]
 );
 assert.deepEqual(
  C.questionAnswers({expected_key_points_vi:['Ý tiếng Việt'],expected_key_points:['English point']}),
  [{vi:'Ý tiếng Việt',en:'English point'}]
 );
 assert.deepEqual(
  C.questionAnswers({expected_key_points:[],expected_key_points_vi:[],rubric:[{label:'Accuracy',max:2,expected:'Exact term',expected_vi:'Thuật ngữ chính xác'},{label:'Reasoning',max:2,expected:''}]}),
  [{vi:'Thuật ngữ chính xác',en:'Exact term'}]
 );
});
test('Projector strictly sanitizes DTO and cinema CSS hides instructor answers',()=>{
 const projJs=readFileSync(new URL('../app/projector.js',import.meta.url),'utf8');
 assert(projJs.includes('function sanitizeProjectorDTO('));
 assert(projJs.includes('PROJECTOR_ALLOWED_KEYS'));
 assert(!projJs.includes('expected_key_points'));
 assert(!projJs.includes('common_misconceptions'));
 const rouJs=readFileSync(new URL('../app/roulette.js',import.meta.url),'utf8');
 assert(rouJs.includes('instructorAnswerHTML(q)'));
 assert(rouJs.includes('rq-answer-panel'));
 const syncBlock=rouJs.slice(rouJs.indexOf('function syncToProjector()'),rouJs.indexOf('if(projSync)projSync.onmessage'));
 assert(!syncBlock.includes('expected_key_points'));
 assert(!syncBlock.includes('rubric'));
 assert(!syncBlock.includes('common_misconceptions'));
 assert(!syncBlock.includes('optional_follow_up'));
 const css=readFileSync(new URL('../app/styles.css',import.meta.url),'utf8');
 assert.match(css,/(?:^|\n)body\.rq-cinema[^{}]*\.rq-answer-panel[^{}]*\{display:none\}/,'cinema hides instructor answers');
});
 test('Studio questionModal keeps title fields independent of topic and examView shows instructor answers',()=>{
 const appJs=readFileSync(new URL('../app/app.js',import.meta.url),'utf8');
 assert(appJs.includes("input('q-title-en',q.title_en||'')"));
 assert(appJs.includes("input('q-title-vi',q.title_vi||'')"));
 assert(!appJs.includes("input('q-title-vi',q.title_vi||q.topic_vi||'')"));
 assert(appJs.includes('C.questionAnswers(q)'));
 assert(appJs.includes('Chỉ giảng viên · Không hiện trên màn chiếu'));
});
test('Projector Editorial Broadcast Draw Sequencer, calm first paint, reduced motion, and question-free Roulette rollCue',()=>{
 const projJs=readFileSync(new URL('../app/projector.js',import.meta.url),'utf8');
 assert(projJs.includes('const projCelebrate=('));
 assert(projJs.includes('proj-fx-canvas'));
 assert(!projJs.includes('#f43f5e'));
 assert(!projJs.includes('#8b5cf6'));
 assert(projJs.includes('draw-deck'));
 assert(projJs.includes('draw-progress'));
 assert(projJs.includes('data-locks='));
 assert(projJs.includes('function buildDrawValues('));
 assert(projJs.includes('function shortTopicLabel('));
 assert(projJs.includes('is-just-revealed'));
 assert(projJs.includes('startProjectorPreview(data.dto)'));
 assert(projJs.includes('let audioUnlocked=false'));
 assert(projJs.includes('let hasRenderedOnce=false'));
 assert(projJs.includes('function render(){'));
 assert(projJs.includes('prefers-reduced-motion: reduce'));
 const css=readFileSync(new URL('../app/styles.css',import.meta.url),'utf8');
 assert(css.includes('.proj-fx-canvas'));
 assert(css.includes('.draw-deck'));
 assert(css.includes('.draw-progress'));
 assert.match(css,/@media\s*\(prefers-reduced-motion:reduce\)/);
 assert.match(css,/\*,\*::before,\*::after\{[^}]*transition-duration:\.01ms!important/,'the shared reduced-motion rule covers reveal transitions');
 assert(css.includes('@media (prefers-reduced-motion:reduce)'));
 const rouJs=readFileSync(new URL('../app/roulette.js',import.meta.url),'utf8');
 assert(rouJs.includes('const rollCue={'));
 const cueBlock=rouJs.slice(rouJs.indexOf('const rollCue={'),rouJs.indexOf('const cardHost=hero.querySelector'));
 assert(!cueBlock.includes('prompt_vi'));
 assert(!cueBlock.includes('expected_key_points'));
 assert(!cueBlock.includes('rubric'));
});


