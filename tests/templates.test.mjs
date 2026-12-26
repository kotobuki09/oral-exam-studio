/**
 * F1/F2/F3 — the "Biểu mẫu" (Templates) tab.
 *
 * F1  the tab exists: a nav entry, a data-view="templates" button and a render-dispatch entry
 * F2  the four sample downloads exist and every one of them goes through download()
 * F3  the two upload entry points are wired to the preview/confirm importers, and the
 *     sample content round-trips through the real parsers (headers in, questions out).
 *
 * app.js is a browser module (it touches document/localStorage at import time), so the
 * structural assertions read the source, and the round-trip assertions exercise the real
 * parsers in app/core.js and app/xlsx.js.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as C from '../app/core.js';
import {xlsxBytes,readXlsxRows} from '../app/xlsx.js';

const appJs=readFileSync(new URL('../app/app.js',import.meta.url),'utf8');

/** Return the source of a top-level function, from its declaration to the next one. */
function fnSource(name){
 const start=appJs.search(new RegExp(`(?:^|\\n)(?:async )?function ${name}\\(`));
 assert.notEqual(start,-1,`function ${name} not found in app/app.js`);
 const rest=appJs.slice(start+1);
 const next=rest.slice(1).search(/\n(?:async )?function [A-Za-z0-9_$]+\(/);
 return next===-1?rest:rest.slice(0,next+1);
}

// ---------------------------------------------------------------- F1: the tab exists

test('F1 · nav array carries the templates entry',()=>{
 const nav=/const nav=\[([\s\S]*?)\];/.exec(appJs);
 assert.ok(nav,'render() must declare the nav array');
 assert.match(nav[1],/\['templates',tr\('Biểu mẫu'\),'download'\]/,'nav needs [templates, Biểu mẫu, download]');
 assert.equal((nav[1].match(/\['templates'/g)||[]).length,1,'templates must appear exactly once in the nav');
});

test('F1 · templates is in the render dispatch map',()=>{
 const dispatch=/\{home:homeView[\s\S]*?\}\[view\]/.exec(appJs);
 assert.ok(dispatch,'render() must dispatch through a view map');
 assert.match(dispatch[0],/\btemplates:templatesView\b/,'dispatch map needs templates:templatesView');
 assert.match(dispatch[0],/\bhome:homeView\b/,'dispatch map must keep the existing views');
});

test('F1 · a data-view="templates" control exists so the tab is reachable',()=>{
 assert.ok(appJs.includes('data-view="templates"'),'the sidebar needs a data-view="templates" button');
});

test('F1 · templatesView renders a page with both sections and no unresolved interpolation',()=>{
 const src=fnSource('templatesView');
 assert.match(src,/pagehead\(/,'templatesView must render through pagehead()');
 assert.match(src,/Tải tệp mẫu/,'download section heading');
 assert.match(src,/Nhập dữ liệu/,'upload section heading');
 // Every <table> in the view must be preceded by a <caption> (rubric D2).
 const tables=(src.match(/<table>/g)||[]).length;
 const captions=(src.match(/<caption>/g)||[]).length;
 assert.ok(tables>0,'the view must show at least one sample table');
 assert.equal(captions,tables,'every table needs a <caption>');
 assert.ok(!/\$\{(?:undefined|NaN)\}/.test(src),'no undefined interpolation');
});

// ---------------------------------------------------------------- F2: downloads

const DOWNLOADS=[
 ['template-download-students-csv','students roster CSV'],
 ['template-download-bank-csv','question bank CSV'],
 ['template-download-bank-xlsx','question bank XLSX'],
 ['template-download-bank-json','question bank JSON']
];

test('F2 · all four download actions exist in the action() chain',()=>{
 for(const [act,label] of DOWNLOADS){
  assert.equal((appJs.match(new RegExp(`act==='${act}'`,'g'))||[]).length,1,`${label}: exactly one handler for ${act}`);
 }
});

test('F2 · every download action calls the shared download() helper',()=>{
 for(const [act,label] of DOWNLOADS){
  const line=appJs.split('\n').find(l=>l.includes(`act==='${act}'`));
  assert.ok(line,`${label}: handler missing`);
  assert.match(line,/download\(/,`${label}: must go through download(name,content,type)`);
  assert.match(line,/toast\(/,'the user gets feedback after a download');
 }
});

test('F2 · every download button in the view is a real <button> with a distinct accessible name',()=>{
 const src=fnSource('templatesView');
 const acts=[...src.matchAll(/btn\(tr\('([^']+)'\),'(template-download-[a-z0-9-]+)'/g)];
 assert.equal(acts.length,DOWNLOADS.length,`expected ${DOWNLOADS.length} download buttons in the view`);
 for(const [,label,act] of acts){
  assert.ok(label.trim().length>8,`button for ${act} needs a descriptive visible name, got "${label}"`);
 }
 assert.equal(new Set(acts.map(a=>a[2])).size,DOWNLOADS.length,'download actions must not repeat');
 for(const [act] of DOWNLOADS)assert.ok(acts.some(a=>a[2]===act),`view is missing a button for ${act}`);
});

test('F2 · CSV downloads use C.toCSV so formula-injection protection applies',()=>{
 const csvLines=appJs.split('\n').filter(l=>/act==='template-download-(students|bank)-csv'/.test(l));
 assert.equal(csvLines.length,2);
 for(const line of csvLines)assert.match(line,/C\.toCSV\(/,'CSV must be produced by C.toCSV');
 const xlsxLine=appJs.split('\n').find(l=>l.includes("act==='template-download-bank-xlsx'"));
 assert.match(xlsxLine,/xlsxBytes\(/,'XLSX must be produced by xlsxBytes()');
});

// ---------------------------------------------------------------- F3: upload round-trip

test('F3 · both upload buttons are wired to the existing preview/confirm importers',()=>{
 const src=fnSource('templatesView');
 assert.match(src,/btn\(tr\('Nhập danh sách sinh viên'\),'import-students'/,'roster upload button');
 assert.match(src,/btn\(tr\('Nhập ngân hàng câu hỏi'\),'import-bank'/,'bank upload button');
 assert.match(appJs,/if\(act==='import-students'\)\{importStudents\(\);return;\}/,'import-students must call importStudents()');
 assert.match(appJs,/if\(act==='import-bank'\)\{importBank\(\);return;\}/,'import-bank must call importBank()');
});

test('F3 · the importers pick files, preview them and only write on explicit confirm',()=>{
 for(const [name,confirmAct] of [['importStudents','confirm-import-students'],['importBank','confirm-import-bank']]){
  const src=fnSource(name);
  assert.match(src,/pickFile\(/i,`${name} must open a file picker`);
  assert.match(src,/modal\(tr\('Xem tr(?:ư|u|\\u01b0)/,`${name} must show a preview modal`);
  assert.match(src,new RegExp(`'${confirmAct}'`),`${name} must offer the ${confirmAct} button`);
  assert.match(src,/\bDRAFT|errors|collisions|changed/,`${name} preview must surface counts or errors`);
 }
});

test('F3 · the roster sample parses back into the expected students',()=>{
 const sample=[['student_id','full_name','class_name'],['00001','Nguyễn Văn An','HSB3102E-A'],['00002','Trần Thị Bình','HSB3102E-A']];
 const parsed=C.parseStudents(C.toCSV(sample));
 assert.equal(parsed.errors.length,0);
 assert.deepEqual(parsed.students,[
  {student_id:'00001',full_name:'Nguyễn Văn An',class_name:'HSB3102E-A'},
  {student_id:'00002',full_name:'Trần Thị Bình',class_name:'HSB3102E-A'}
 ]);
 assert.deepEqual(Object.keys(parsed.students[0]).sort(),['class_name','full_name','student_id']);
});

test('F3 · the question template carries the documented headers and example rows',()=>{
 const rows=C.questionTemplateRows();
 assert.ok(Array.isArray(rows)&&rows.length>=3,'template needs a header row plus example rows');
 assert.equal(rows[0].length,rows[1].length,'every example row must match the header width');
 assert.ok(rows[0].includes('id')&&rows[0].includes('prompt_en')&&rows[0].includes('rubric_json'),'core headers present');
 assert.ok(!rows[0].includes('full_question_json'),'template omits the redundant full_question_json column');
 assert.deepEqual(rows[0],C.QUESTION_HEADERS.filter(h=>h!=='full_question_json'),'template columns follow QUESTION_HEADERS order');
 assert.equal(new Set(rows.slice(1).map(r=>r[3])).size,2,'one example question per group (A and B)');
});

test('F3 · the question CSV sample round-trips through parseBank with zero errors',()=>{
 const parsed=C.parseBank(C.toCSV(C.questionTemplateRows()),'template.csv');
 assert.equal(parsed.questions.length,2);
 assert.deepEqual(parsed.errors,[]);
 for(const q of parsed.questions){
  assert.equal(q.review_status,'DRAFT','imported questions are always drafts');
  assert.ok(q.rubric.length===3&&q.rubric.every(r=>r.expected),'each question keeps its 3-criterion rubric');
  assert.ok(['A','B'].includes(q.question_group));
 }
});

test('F3 · the question XLSX sample round-trips through parseBankRows with zero errors',async()=>{
 const rows=await readXlsxRows(xlsxBytes(C.questionTemplateRows()));
 const parsed=C.parseBankRows(rows,'template.xlsx');
 assert.equal(parsed.questions.length,2,'both example questions survive the spreadsheet round-trip');
 assert.deepEqual(parsed.errors,[]);
 assert.equal(parsed.questions[0].prompt_en,C.questionTemplateRows()[1][5]);
});

test('F3 · the question JSON sample round-trips through parseBank with zero errors',()=>{
 // The JSON sample carries the same content as the spreadsheet columns, decoded into the
 // typed shape parseBank() validates (lecture_ids as numbers, rubric as objects, ...).
 const questions=C.questionTemplateRows().slice(1).map(row=>{
  const col=name=>row[C.questionTemplateRows()[0].indexOf(name)];
  return {
   id:col('id'),family_id:col('family_id'),lecture_ids:String(col('lecture_ids')).split(';').map(Number),
   question_group:col('question_group'),difficulty_band:col('difficulty_band'),
   prompt_en:col('prompt_en'),prompt_vi:col('prompt_vi'),context:col('context'),
   expected_key_points:JSON.parse(col('expected_key_points_json')),
   rubric:JSON.parse(col('rubric_json')),
   source_refs:JSON.parse(col('source_refs_json')),
   time_limit_seconds:Number(col('time_limit_seconds')),
   integrated:col('integrated')==='true',
   max_score:JSON.parse(col('rubric_json')).reduce((n,r)=>n+r.max,0)
  };
 });
 const parsed=C.parseBank(JSON.stringify({schema_version:C.SCHEMA_VERSION,questions}),'template.json');
 assert.equal(parsed.questions.length,2);
 assert.deepEqual(parsed.errors,[]);
 assert.equal(parsed.questions[1].question_group,'B');
 assert.ok(parsed.questions.every(q=>q.lecture_ids.every(n=>Number.isInteger(n))),'lecture_ids stay numeric');
});

test('F3 · malformed uploads fail with an actionable message instead of silently importing',()=>{
 assert.throws(()=>C.parseStudents(''),/Danh sách sinh viên trống/,'an empty roster is rejected');
 assert.throws(()=>C.parseBank('',"bad.json"),/JSON|Unexpected|no questions|không/i,'a broken JSON bank is rejected');
 // A roster missing a mandatory column is rejected up front with a message naming the column.
 assert.throws(()=>C.parseStudents(C.toCSV([['student_id','full_name'],['00001','Nguyễn Văn An']])),/class_name/,'missing class_name is named in the error');
 // A structurally invalid question is collected as a row error, which disables the confirm button.
 const invalid=C.parseBank(JSON.stringify({questions:[{id:'X'}]}),'t.json');
 assert.ok(invalid.errors.length>0,'an invalid question must produce row errors');
 assert.match(invalid.errors[0],/Row 1/,'errors are reported per row so the user can fix the file');
});
