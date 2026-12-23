import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../app/core.js';
import {slugCourseCode,parseCourseTopics,addCourse,listCourses} from '../app/courses.js';

function makeLocalStorage(){
 const map=new Map();
 return {
  getItem:k=>map.has(k)?map.get(k):null,
  setItem:(k,v)=>map.set(k,String(v)),
  removeItem:k=>map.delete(k)
 };
}

test('courses · title-only creation auto-generates code and defaults to single all-subject bucket',()=>{
 const prev=globalThis.localStorage;
 globalThis.localStorage=makeLocalStorage();
 try{
  const c=addCourse({id:'',title:'Kinh tế vi mô 101',topics:''});
  assert.match(c.id,/^[A-Z0-9_-]{2,24}$/);
  assert.deepEqual(c.topics,['Tất cả câu hỏi']);
  assert.ok(listCourses().some(x=>x.id===c.id));

  const c12=addCourse({id:'',title:'Xác suất thống kê',topics:'12'});
  assert.equal(c12.topics.length,12);
  assert.equal(c12.topics[0],'Bài 01');
  assert.equal(c12.topics[11],'Bài 12');

  const slug=slugCourseCode('Trí tuệ nhân tạo');
  assert.equal(slug,'TRI-TUE-NHAN-TAO');
  assert.deepEqual(parseCourseTopics('Chương 1\nChương 2; Chương 3'),['Chương 1','Chương 2','Chương 3']);
 }finally{
  globalThis.localStorage=prev;
 }
});

test('questions · ALL group validates, pairs freely, and calculates capacity without A/B labels',()=>{
 const q=(id,lec,topic='')=>({
  id,family_id:'F-'+id,lecture_ids:lec,topic_vi:topic,
  question_group:'ALL',difficulty_band:'standard',
  prompt_en:'Explain concept '+id,prompt_vi:'Giải thích khái niệm '+id,
  expected_key_points:[],rubric:[{label:'Accuracy',max:2,expected:''},{label:'Reasoning',max:2,expected:''},{label:'Example / verification',max:1,expected:''}],
  source_refs:[],max_score:5,time_limit_seconds:120,review_status:'APPROVED',version:1,integrated:lec.length>1
 });
 const bank=[q('Q1',[1],'Khái niệm'),q('Q2',[1],'Khái niệm'),q('Q3',[2],'Phân tích'),q('Q4',[3],'Phân tích')];
 bank.forEach(item=>assert.deepEqual(C.validateQuestion(item),[]));

 const exam={id:'EX1',name:'Flexible',class_name:'C1',lectures:[1,2,3],difficulty:['standard'],time_limit_seconds:120,allow_same_lecture:true,allow_reuse:false,integrated:true,pair_mode:'any'};
 const cap=C.capacity(bank,exam,[]);
 assert.equal(cap.mode,'any');
 assert.equal(cap.ALL,4);
 assert.equal(cap.guaranteedPairs,2);

 const pair=C.choosePair(bank,exam,[]);
 assert.equal(pair.length,2);
 assert.notEqual(pair[0].family_id,pair[1].family_id);

 const byLec=C.groupQuestionsBy(bank,'lecture',['Mở đầu','Mô hình','Đánh giá']);
 assert.equal(byLec.length,3);
 assert.equal(byLec[0].title,'Bài 01 · Mở đầu');
 assert.equal(byLec[0].items.length,2);

 const byTopic=C.groupQuestionsBy(bank,'topic');
 assert.equal(byTopic.length,2);

 const flat=C.groupQuestionsBy(bank,'all');
 assert.equal(flat.length,1);
 assert.equal(flat[0].items.length,4);

 const byGroup=C.groupQuestionsBy(bank,'group');
 assert.equal(byGroup.length,1);
 assert.equal(byGroup[0].key,'group:ALL');
});

test('students · parseBulkStudents accepts plain names, ID/Name CSV, and Excel TSV',()=>{
 const rows=C.parseBulkStudents('Nguyễn Văn An\nSV010, Trần Thị Bình\nLê Minh Châu\tSV020\tLớp B','Lớp A');
 assert.equal(rows.length,3);
 assert.equal(rows[0].full_name,'Nguyễn Văn An');
 assert.equal(rows[0].class_name,'Lớp A');
 assert.match(rows[0].student_id,/^SV\d{3}$/);
 assert.deepEqual(rows[1],{student_id:'SV010',full_name:'Trần Thị Bình',class_name:'Lớp A'});
 assert.deepEqual(rows[2],{student_id:'SV020',full_name:'Lê Minh Châu',class_name:'Lớp B'});
});

test('lectures · parseLectureIds handles flexible user input safely',()=>{
 assert.deepEqual(C.parseLectureIds('',8),[1]);
 assert.deepEqual(C.parseLectureIds('all',8),[1]);
 assert.deepEqual(C.parseLectureIds('Bài 2, 5; 2',8),[2,5]);
 assert.deepEqual(C.parseLectureIds('99',8),[1]);
});
