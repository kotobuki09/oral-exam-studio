import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {purgeUntouchedStarterData,STARTER_BANK_FLAG} from '../app/course-bank.js';
import {DEFAULT_COURSE,DEMO_TOPICS,courseTopicsForMode,courseDisplayLabel} from '../app/courses.js';

test('live mode · starter bank seeding is strictly gated to demo mode',()=>{
 const appJs=readFileSync(new URL('../app/app.js',import.meta.url),'utf8');
 const rouletteJs=readFileSync(new URL('../app/roulette.js',import.meta.url),'utf8');
 assert.match(appJs,/async function seedStarterBank\(\)\{\s*if\(!STARTER_COURSE\|\|mode!=='demo'\)return;/);
 assert.match(rouletteJs,/async function seedStarterBank\(\)\{\s*if\(!STARTER_COURSE\|\|mode!=='demo'\)return;/);
});

test('live mode · default workspace uses neutral label and single subject bucket, while demo keeps starter topics',()=>{
 assert.equal(courseDisplayLabel(DEFAULT_COURSE,'real').label,'Mặc định');
 assert.deepEqual(courseTopicsForMode(DEFAULT_COURSE,'real'),['Tất cả câu hỏi']);
 assert.equal(courseDisplayLabel(DEFAULT_COURSE,'demo').label,'DEMO');
 assert.deepEqual(courseTopicsForMode(DEFAULT_COURSE,'demo'),[...DEMO_TOPICS]);

 const custom={id:'CS101',title:'Cấu trúc dữ liệu',school:'COURSE',topics:['Bài 01','Bài 02']};
 assert.equal(courseDisplayLabel(custom,'real').label,'CS101');
 assert.deepEqual(courseTopicsForMode(custom,'real'),['Bài 01','Bài 02']);
});

test('live mode · purgeUntouchedStarterData removes only unreferenced demo records and preserves real data',()=>{
 const state={
  settings:{[STARTER_BANK_FLAG]:true},
  questions:[
   {id:'DEMO-L01-A01',prompt_en:'Sample 1'},
   {id:'DEMO-L01-A02',prompt_en:'Sample used in attempt'},
   {id:'REAL-Q1',prompt_en:'Real question'}
  ],
  students:[
   {student_id:'DEMO001',full_name:'Sinh viên mẫu 01',class_name:'HSB-DEMO'},
   {student_id:'DEMO002',full_name:'Sinh viên mẫu 02',class_name:'HSB-DEMO'},
   {student_id:'SV100',full_name:'Nguyễn Minh Anh',class_name:'K65'}
  ],
  exams:[
   {id:'exam-demo',name:'Giữa kỳ - Lớp thử nghiệm',class_name:'HSB-DEMO'},
   {id:'exam-real',name:'Thi thật K65',class_name:'K65'}
  ],
  attempts:[
   {id:'att-1',exam_id:'exam-demo',student_id:'DEMO002',assignments:[{snapshot:{id:'DEMO-L01-A02'}}]}
  ],
  audit:[]
 };

 const res=purgeUntouchedStarterData(state);
 assert.deepEqual(res.value,{questions:1,students:1,exams:0});
 assert.deepEqual(state.questions.map(q=>q.id),['DEMO-L01-A02','REAL-Q1']);
 assert.deepEqual(state.students.map(s=>s.student_id),['DEMO002','SV100']);
 assert.deepEqual(state.exams.map(e=>e.id),['exam-demo','exam-real']);
 assert.equal(state.settings[STARTER_BANK_FLAG],true);

 // When no attempts reference demo records, everything demo is completely removed
 state.attempts=[];
 const res2=purgeUntouchedStarterData(state);
 assert.deepEqual(res2.value,{questions:1,students:1,exams:1});
 assert.deepEqual(state.questions.map(q=>q.id),['REAL-Q1']);
 assert.deepEqual(state.students.map(s=>s.student_id),['SV100']);
 assert.deepEqual(state.exams.map(e=>e.id),['exam-real']);
 assert.equal(state.settings[STARTER_BANK_FLAG],undefined);
});
