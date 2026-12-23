import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {quickQuestionFromText,summarizeGrades,studentExamStatus,validateQuestion} from '../app/core.js';
import {DEFAULT_COURSE,courseDisplayLabel} from '../app/courses.js';

test('quickQuestionFromText creates an immediately usable, schema-valid question',()=>{
 const qVi=quickQuestionFromText('Trình bày sự khác nhau giữa khóa chính và khóa ngoại?',{lecture:3,topic:'CSDL',time:150,examiner:'Cô Lan'});
 assert.equal(qVi.review_status,'APPROVED');
 assert.equal(qVi.question_group,'ALL');
 assert.deepEqual(qVi.lecture_ids,[3]);
 assert.equal(qVi.topic_vi,'CSDL');
 assert.equal(qVi.time_limit_seconds,150);
 assert.equal(qVi.prompt_vi,'Trình bày sự khác nhau giữa khóa chính và khóa ngoại?');
 assert.equal(qVi.approved_by,'Cô Lan');
 assert.deepEqual(validateQuestion(qVi,false),[]);

 const qEn=quickQuestionFromText('Explain ACID properties with an example.');
 assert.equal(qEn.prompt_en,'Explain ACID properties with an example.');
 assert.equal(qEn.prompt_vi,'');
 assert.deepEqual(validateQuestion(qEn,false),[]);

 assert.throws(()=>quickQuestionFromText('  '));
});

test('summarizeGrades computes accurate stats, bins, and pass rate',()=>{
 const empty=summarizeGrades([]);
 assert.equal(empty.count,0);
 assert.equal(empty.avg,null);
 assert.deepEqual(empty.bins,[0,0,0,0,0]);

 const stats=summarizeGrades([3.5,5,7.25,8.5,10]);
 assert.equal(stats.count,5);
 assert.equal(stats.min,3.5);
 assert.equal(stats.max,10);
 assert.equal(stats.passCount,4);
 assert.equal(stats.passRate,80);
 assert.equal(Number(stats.avg.toFixed(2)),6.85);
 assert.deepEqual(stats.bins,[0,1,1,1,2]);
});

test('studentExamStatus resolves latest status, completed score, and attempt counts',()=>{
 const attempts=[
  {id:'a1',exam_id:'e1',student_id:'S1',attempt_no:1,status:'ABSENT',assignments:[]},
  {id:'a2',exam_id:'e1',student_id:'S1',attempt_no:2,status:'COMPLETED',assignments:[
   {slot:1,active:true,scores:[2,1.5,1],snapshot:{rubric:[{max:2},{max:2},{max:1}]}},
   {slot:2,active:true,scores:[2,2,0.5],snapshot:{rubric:[{max:2},{max:2},{max:1}]}}
  ]}
 ];
 assert.deepEqual(studentExamStatus('S1',attempts),{status:'COMPLETED',score:9,completedCount:1,attemptId:'a2'});
 assert.deepEqual(studentExamStatus('S2',attempts),{status:'PENDING',score:null,completedCount:0,attemptId:''});
});

test('UX polish · no native confirm(), no double-escaped toast, compact course option, neutral theatre defaults',()=>{
 const appJs=readFileSync(new URL('../app/app.js',import.meta.url),'utf8');
 const casinoJs=readFileSync(new URL('../app/casino-roll.js',import.meta.url),'utf8');
 assert.equal(/\bconfirm\(/.test(appJs),false);
 assert.equal(/toast\(`Chuyển sang \$\{h\(/.test(appJs),false);
 assert.equal(courseDisplayLabel(DEFAULT_COURSE,'real').option,'Mặc định · Chính thức');
 assert.equal(/HSB3102E/.test(casinoJs),false);
});
