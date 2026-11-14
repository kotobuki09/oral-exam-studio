import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as C from '../app/core.js';

const lecturerColumns = ['Semester','Grade ID','Enrollment ID','Student','Student Code','Student Name','Student Date of Birth','Gender','Course','Course Class','Part 1 (10%)','Part 2 (30%)','Overall Grade Scale 4','Overall Grade Scale 10','GPA Letter','Eligible for final exam','Reasons for ineligible','Added Time','Modified Time'];
const row=(id,name,cls='HSB3102E/MAS4')=>['Sem261','100000','100001',`${id} - ${name}`,id,name,'01/01/2005','Female','HSB3102E',cls,'10','8','','','','true','','06/11/2026','06/11/2026'];
const fixture = C.toCSV([lecturerColumns,row('00123456','Nguyễn Minh Anh'),row('23080009','Trần Thị Huyền, Anh')], false);

const state=()=>({students:[],attempts:[],audit:[],settings:{examiner:'QA'}});

test('Lecturer-grade CSV with 19 columns maps only Student Code, Student Name, Course Class',()=>{
 const p=C.parseStudents(fixture);
 assert.equal(p.format,'grades-lecturer');
 assert.deepEqual(p.columns,{student_id:'Student Code',full_name:'Student Name',class_name:'Course Class'});
 assert.deepEqual(p.students,[
  {student_id:'00123456',full_name:'Nguyễn Minh Anh',class_name:'HSB3102E/MAS4'},
  {student_id:'23080009',full_name:'Trần Thị Huyền, Anh',class_name:'HSB3102E/MAS4'}
 ]);
 assert.equal(p.errors.length,0);
 assert.equal(Object.keys(p.students[0]).length,3);
 assert(p.ignored_columns.includes('Student Date of Birth'));
 assert(p.ignored_columns.includes('Part 1 (10%)'));
});
test('Minimal 3-column CSV remains fully compatible (BOM, case and header order)',()=>{
 const csv=C.toCSV([['Class_Name','FULL_NAME','STUDENT_ID'],['HSB3102E-A','Lê Thị Bình','00000042']],false);
 const p=C.parseStudents(csv);
 assert.deepEqual(p.students,[{student_id:'00000042',full_name:'Lê Thị Bình',class_name:'HSB3102E-A'}]);
 assert.equal(p.format,'student-roster');
 assert.equal(p.errors.length,0);
});
test('A malformed file and duplicate Student Code produce actionable validation',()=>{
 assert.throws(()=>C.parseStudents('Grade ID,Student Name,Course Class\n001,Nguyễn Minh,HSB'),/Thiếu cột student_id/);
 const p=C.parseStudents(C.toCSV([lecturerColumns,row('00004','Nguyễn A'),row('00004','Nguyễn B')],false));
 assert.equal(p.errors.length,1);
 assert.match(p.errors[0],/trùng trong file/);
});
test('Import skips existing rows on repeat without duplicating students or destroying grades',()=>{
 const s=state(),imported=C.parseStudents(fixture).students;
 const first=C.mergeStudents(s,imported,{format:'grades-lecturer',filename:'Grades-Lecturer.csv'});
 assert.deepEqual(first,{added:2,updated:0,skipped:0});
 assert.equal(s.students.length,2);
 const scoreSnapshot={id:'attempt-1',student_id:'00123456',grades:[4,5],student_snapshot:{...s.students[0]}};
 s.attempts.push(scoreSnapshot);
 assert.deepEqual(C.mergeStudents(s,imported),{added:0,updated:0,skipped:2});
 assert.equal(s.students.length,2);
 assert.deepEqual(s.attempts[0],scoreSnapshot);
});
test('Changing a name or class requires explicit opt-in and does not rewrite old attempt snapshots',()=>{
 const s=state();C.mergeStudents(s,[{student_id:'0001',full_name:'Original',class_name:'Old'}]);
 s.attempts.push({id:'a',student_snapshot:{...s.students[0]},grades:[3.5,4.25]});
 const incoming=[{student_id:'0001',full_name:'Updated',class_name:'HSB3102E/MAS4'}];
 assert.deepEqual(C.mergeStudents(s,incoming),{added:0,updated:0,skipped:1});
 assert.equal(s.students[0].full_name,'Original');
 assert.deepEqual(C.mergeStudents(s,incoming,{updateExisting:true}),{added:0,updated:1,skipped:0});
 assert.equal(s.students[0].full_name,'Updated');
 assert.equal(s.students[0].class_name,'HSB3102E/MAS4');
 assert.equal(s.attempts[0].student_snapshot.full_name,'Original');
 assert.deepEqual(s.attempts[0].grades,[3.5,4.25]);
});
test('Import preview is mapped, privacy-conscious, and confirms with domain merge',()=>{
 const js=readFileSync(new URL('../app/app.js',import.meta.url),'utf8');
 const section=js.slice(js.indexOf('function importStudents(){'),js.indexOf('async function exportBackup(){'));
 assert(section.includes('C.parseStudents(text)'));
 assert(section.includes('p.columns'));
 assert(section.includes('Không nhập điểm học phần'));
 assert(section.includes('import-update-existing'));
 assert(js.includes('C.mergeStudents(s,students,{updateExisting'));
});