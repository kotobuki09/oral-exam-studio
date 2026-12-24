import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../app/core.js';
import {
 BACKUP_KIND,
 BACKUP_VERSION,
 canonicalJSON,
 checksumState,
 auditEntityKey,
 createBackup,
 verifyBackup,
 upgradeBackupV1,
 createRollbackSnapshot,
 diffBackup,
 stableEqual,
 backupSummary
} from '../app/backup.js';

const ISO='2026-01-01T00:00:00.000Z';

function makeQuestion(id,overrides={}){
 return {
  id,
  version:1,
  family_id:`F-${id}`,
  lecture_ids:[1],
  topic:'Test topic',
  topic_vi:'',
  learning_objective:'',
  question_group:'ALL',
  difficulty_band:'standard',
  prompt_en:`Explain ${id}.`,
  prompt_vi:'',
  context:'',
  expected_key_points:['A key point'],
  acceptable_alternatives:[],
  common_misconceptions:[],
  optional_follow_up:'',
  rubric:[
   {label:'Accuracy',max:2,expected:'Accurate'},
   {label:'Reasoning',max:2,expected:'Logical'},
   {label:'Example / verification',max:1,expected:'Concrete example'}
  ],
  max_score:5,
  time_limit_seconds:120,
  source_refs:['Synthetic fixture'],
  review_status:'DRAFT',
  integrated:false,
  created_at:ISO,
  updated_at:ISO,
  ...overrides
 };
}

function makeStudent(overrides={}){
 return {student_id:'S001',full_name:'Student One',class_name:'Class A',...overrides};
}

function makeExam(overrides={}){
 return {
  id:'exam-1',
  name:'Midterm',
  class_name:'Class A',
  lectures:[1],
  difficulty:['standard'],
  allow_same_lecture:true,
  allow_reuse:false,
  integrated:false,
  time_limit_seconds:120,
  created_at:ISO,
  ...overrides
 };
}

function makeAttempt(overrides={}){
 const student=makeStudent();
 const exam=makeExam();
 return {
  id:'attempt-1',
  exam_id:exam.id,
  student_id:student.student_id,
  student_snapshot:structuredClone(student),
  exam_snapshot:structuredClone(exam),
  attempt_no:1,
  retake_reason:'',
  status:'PENDING',
  assignments:[],
  visible_slot:1,
  notes:'',
  revision:0,
  created_at:ISO,
  updated_at:ISO,
  ...overrides
 };
}

function makeState(overrides={}){
 return {
  schema_version:1,
  revision:1,
  created_at:ISO,
  updated_at:ISO,
  settings:{examiner:'Instructor',last_backup_export:null,language:'en',course_id:'HSB3102E'},
  questions:[makeQuestion('Q1')],
  students:[makeStudent()],
  exams:[makeExam()],
  attempts:[makeAttempt()],
  audit:[{id:'EV1',at:ISO,actor:'Instructor',type:'INITIALIZED',details:{mode:'demo'}}],
  ...overrides
 };
}

function reverseKeys(value){
 if(Array.isArray(value))return value.map(reverseKeys);
 if(value&&typeof value==='object'){
  const out={};
  for(const key of Object.keys(value).reverse())out[key]=reverseKeys(value[key]);
  return out;
 }
 return value;
}

function deepFreeze(value){
 if(value&&typeof value==='object'&&!Object.isFrozen(value)){
  Object.freeze(value);
  for(const item of Object.values(value))deepFreeze(item);
 }
 return value;
}

const baseOptions={mode:'demo',courseId:'HSB3102E',appVersion:'2.0.0',exportedAt:'2026-02-03T04:05:06.000Z'};

test('backup v2 · constants, metadata, counts and checksum shape',async()=>{
 assert.equal(C.SCHEMA_VERSION,1,'workspace schema stays v1');
 assert.equal(BACKUP_KIND,'HSB3102E_ORAL_BACKUP');
 assert.equal(BACKUP_VERSION,2);

 const state=deepFreeze(makeState());
 const backup=await createBackup(state,baseOptions);

 assert.equal(backup.kind,BACKUP_KIND);
 assert.equal(backup.schema_version,2);
 assert.equal(backup.mode,'demo');
 assert.equal(backup.course_id,'HSB3102E');
 assert.equal(backup.app_version,'2.0.0');
 assert.equal(backup.exported_at,'2026-02-03T04:05:06.000Z');
 assert.deepEqual(backup.counts,{questions:1,students:1,exams:1,attempts:1,audit:1});
 assert.match(backup.checksum,/^sha256:[0-9a-f]{64}$/);
 assert.deepEqual(backup.state,state);
 assert.notEqual(backup.state,state,'backup owns a defensive state copy');

 // Synchronous core validator recognizes the v2 envelope and validates state shape.
 assert.deepEqual(C.validateBackup(backup,'demo'),state);
});

test('backup v2 · checksum is deterministic across object key insertion order',async()=>{
 const state=makeState({
  questions:[makeQuestion('Q1',{prompt_en:'Explain keys.',source_refs:['a','b']})],
  settings:{course_id:'HSB3102E',language:'en',examiner:'Instructor',last_backup_export:null}
 });
 const reordered=reverseKeys(state);
 assert.notDeepEqual(Object.keys(state),Object.keys(reordered));

 const a=await createBackup(state,baseOptions);
 const b=await createBackup(reordered,baseOptions);

 assert.equal(a.checksum,b.checksum);
 assert.match(a.checksum,/^sha256:[0-9a-f]{64}$/);
 assert.equal(canonicalJSON(state),canonicalJSON(reordered));
 assert.equal(stableEqual(state,reordered),true);
});

test('backup v2 · verifyBackup round-trips and rejects tampering without mutating input',async()=>{
 const state=makeState();
 const backup=await createBackup(state,baseOptions);
 const frozen=deepFreeze(structuredClone(backup));

 const verified=await verifyBackup(frozen,{mode:'demo'});
 assert.deepEqual(verified,state);
 assert.notEqual(verified,frozen.state);

 const tamperedState=structuredClone(backup);
 tamperedState.state.questions[0].prompt_en='Tampered prompt';
 await assert.rejects(verifyBackup(tamperedState,{mode:'demo'}),/checksum mismatch|modified|corrupted/i);

 const tamperedChecksum=structuredClone(backup);
 tamperedChecksum.checksum='sha256:'+'0'.repeat(64);
 await assert.rejects(verifyBackup(tamperedChecksum,{mode:'demo'}),/checksum mismatch/i);

 const missingChecksum=structuredClone(backup);
 delete missingChecksum.checksum;
 await assert.rejects(verifyBackup(missingChecksum,{mode:'demo'}),/checksum/i);

 const tamperedCounts=structuredClone(backup);
 tamperedCounts.counts.questions+=1;
 await assert.rejects(verifyBackup(tamperedCounts,{mode:'demo'}),/counts\.questions|does not match state/i);

 await assert.rejects(verifyBackup(backup,{mode:'real'}),/Demo and real backups cannot be mixed/);
});

test('backup v2 · verifyBackup accepts legacy v1 backups without a checksum',async()=>{
 const state=makeState();
 const legacy={kind:BACKUP_KIND,schema_version:1,mode:'demo',exported_at:ISO,state};
 deepFreeze(legacy);

 assert.deepEqual(C.validateBackup(legacy,'demo'),state);
 const verified=await verifyBackup(legacy,{mode:'demo'});
 assert.deepEqual(verified,state);
 assert.notEqual(verified,legacy.state);
 await assert.rejects(verifyBackup(legacy,{mode:'real'}),/Demo and real backups cannot be mixed/);
});

test('backup v2 · verifyBackup rejects unknown schema versions, wrong kind and invalid state',async()=>{
 const backup=await createBackup(makeState(),baseOptions);

 await assert.rejects(verifyBackup({...backup,schema_version:3},{mode:'demo'}),/Unsupported backup schema version 3/);
 await assert.rejects(verifyBackup({...backup,kind:'SOMETHING_ELSE'},{mode:'demo'}),/Unsupported backup schema/);
 assert.throws(()=>C.validateBackup({...backup,schema_version:3},'demo'),/Unsupported backup schema version 3/);

 // Even a matching checksum cannot make an invalid state valid.
 const invalid=structuredClone(backup);
 invalid.state.questions.push(makeQuestion('Q1'));
 invalid.counts.questions=2;
 invalid.checksum=await checksumState(invalid.state);
 await assert.rejects(verifyBackup(invalid,{mode:'demo'}),/Duplicate questions identifiers/);
});

test('backup v2 · upgradeBackupV1 creates a verifying v2 backup and preserves metadata',async()=>{
 const legacy={
  kind:BACKUP_KIND,
  schema_version:1,
  mode:'demo',
  course_id:'HSB3102E',
  app_version:'1.8.0',
  exported_at:'2025-05-06T07:08:09.000Z',
  note:'legacy metadata',
  checksum:'sha256:'+'0'.repeat(64),
  state:makeState()
 };
 const before=structuredClone(legacy);
 deepFreeze(legacy);

 const upgraded=await upgradeBackupV1(legacy);
 assert.deepEqual(legacy,before,'upgrade never mutates the legacy backup');
 assert.equal(upgraded.schema_version,2);
 assert.equal(upgraded.kind,BACKUP_KIND);
 assert.equal(upgraded.mode,'demo');
 assert.equal(upgraded.course_id,'HSB3102E');
 assert.equal(upgraded.app_version,'1.8.0');
 assert.equal(upgraded.exported_at,'2025-05-06T07:08:09.000Z');
 assert.equal(upgraded.note,'legacy metadata');
 assert.deepEqual(upgraded.counts,{questions:1,students:1,exams:1,attempts:1,audit:1});
 assert.match(upgraded.checksum,/^sha256:[0-9a-f]{64}$/);
 assert.notEqual(upgraded.checksum,legacy.checksum);
 assert.deepEqual(upgraded.state,legacy.state);
 assert.deepEqual(await verifyBackup(upgraded,{mode:'demo'}),legacy.state);

 const override=await upgradeBackupV1(legacy,{mode:'demo',courseId:'OTHER',appVersion:'9.9.9',exportedAt:ISO});
 assert.equal(override.course_id,'OTHER');
 assert.equal(override.app_version,'9.9.9');
 assert.equal(override.exported_at,ISO);
 await assert.rejects(upgradeBackupV1(upgraded,{mode:'demo'}),/Only legacy backup schema version 1 can be upgraded/);
});

test('backup v2 · diffBackup reports added/removed/changed keys and never mutates',()=>{
 const current=deepFreeze({
  questions:[makeQuestion('Q1'),makeQuestion('Q2')],
  students:[makeStudent({student_id:'S1'}),makeStudent({student_id:'S2'})],
  exams:[makeExam({id:'exam-1'}),makeExam({id:'exam-2'})],
  attempts:[{id:'attempt-1',status:'PENDING'},{id:'attempt-2',status:'PENDING'}],
  audit:[
   {id:'EV1',type:'INITIALIZED',at:'t1',details:{mode:'demo'}},
   {type:'LEGACY',at:'t1',details:{old:true}}
  ]
 });
 const backup=deepFreeze({
  questions:[makeQuestion('Q1',{prompt_en:'Changed prompt.'}),makeQuestion('Q3')],
  students:[makeStudent({student_id:'S1',full_name:'Changed Student'}),makeStudent({student_id:'S3'})],
  exams:[makeExam({id:'exam-1',name:'Changed exam'}),makeExam({id:'exam-3'})],
  attempts:[{id:'attempt-1',status:'IN_PROGRESS'},{id:'attempt-3',status:'PENDING'}],
  audit:[
   {id:'EV1',type:'INITIALIZED',at:'t1',details:{mode:'real'}},
   {type:'LEGACY',at:'t1',details:{old:true}},
   {type:'ADDED',at:'t2',details:{new:true}}
  ]
 });
 const currentBefore=structuredClone(current);
 const backupBefore=structuredClone(backup);

 const diff=diffBackup(current,backup);
 assert.deepEqual(diff.questions,{added:['Q3'],removed:['Q2'],changed:['Q1']});
 assert.deepEqual(diff.students,{added:['S3'],removed:['S2'],changed:['S1']});
 assert.deepEqual(diff.exams,{added:['exam-3'],removed:['exam-2'],changed:['exam-1']});
 assert.deepEqual(diff.attempts,{added:['attempt-3'],removed:['attempt-2'],changed:['attempt-1']});
 assert.deepEqual(diff.audit,{added:[auditEntityKey({type:'ADDED',at:'t2'},2)],removed:[],changed:['EV1']});
 assert.equal(diff.audit.added[0],'audit:ADDED@t2#2');
 assert.equal(diff.summary.hasChanges,true);
 assert.equal(diff.summary.added,5);
 assert.equal(diff.summary.removed,4);
 assert.equal(diff.summary.changed,5);
 assert.deepEqual(diff.summary.current,{questions:2,students:2,exams:2,attempts:2,audit:2});
 assert.deepEqual(diff.summary.backup,{questions:2,students:2,exams:2,attempts:2,audit:3});
 assert.deepEqual(diff.summary.collections.questions,{current:2,backup:2,added:1,removed:1,changed:1,unchanged:0});
 assert.deepEqual(current,currentBefore,'diff does not mutate current state');
 assert.deepEqual(backup,backupBefore,'diff does not mutate backup state');

 // A backup envelope can be passed directly, and object key order is irrelevant.
 const envelopeDiff=diffBackup(current,{kind:BACKUP_KIND,schema_version:BACKUP_VERSION,state:backup});
 assert.deepEqual(envelopeDiff,diff);
 const reordered=reverseKeys(makeState());
 const noChanges=diffBackup(makeState(),reordered);
 assert.equal(noChanges.summary.hasChanges,false);
 assert.deepEqual(noChanges.questions,{added:[],removed:[],changed:[]});
});

test('backup v2 · rollback snapshot is now-dated, verifies, and preserves the source state',async()=>{
 const state=deepFreeze(makeState());
 const before=Date.now();
 const snapshot=await createRollbackSnapshot(state,{
  mode:'demo',courseId:'HSB3102E',appVersion:'2.0.0',reason:'before restore'
 });
 const after=Date.now();

 assert.equal(snapshot.schema_version,2);
 assert.equal(snapshot.mode,'demo');
 assert.equal(snapshot.course_id,'HSB3102E');
 assert.equal(snapshot.rollback_reason,'before restore');
 assert.match(snapshot.checksum,/^sha256:[0-9a-f]{64}$/);
 const exported=Date.parse(snapshot.exported_at);
 assert.ok(exported>=before&&exported<=after,'rollback snapshot exported_at is now');
 assert.deepEqual(await verifyBackup(snapshot,{mode:'demo'}),state);
});

test('backup v2 · backupSummary exposes format, counts and checksum info',async()=>{
 const state=makeState();
 const v2=await createBackup(state,baseOptions);
 const summary2=backupSummary(v2);
 assert.equal(summary2.format,'v2');
 assert.equal(summary2.schema_version,2);
 assert.equal(summary2.kind,BACKUP_KIND);
 assert.equal(summary2.mode,'demo');
 assert.equal(summary2.course_id,'HSB3102E');
 assert.equal(summary2.app_version,'2.0.0');
 assert.equal(summary2.exported_at,baseOptions.exportedAt);
 assert.deepEqual(summary2.counts,{questions:1,students:1,exams:1,attempts:1,audit:1});
 assert.equal(summary2.checksum_algorithm,'sha256');
 assert.equal(summary2.has_checksum,true);
 assert.equal(summary2.state_schema_version,1);

 const v1=backupSummary({kind:BACKUP_KIND,schema_version:1,mode:'demo',state});
 assert.equal(v1.format,'v1');
 assert.deepEqual(v1.counts,{questions:1,students:1,exams:1,attempts:1,audit:1});
 assert.equal(v1.has_checksum,false);
 const unknown=backupSummary(null);
 assert.equal(unknown.format,'unknown');
 assert.equal(unknown.kind,null);
});

test('backup v2 · a 100-question state round-trips cleanly',async()=>{
 const questions=Array.from({length:100},(_,i)=>makeQuestion(`Q${String(i).padStart(3,'0')}`));
 const state=makeState({questions,students:[],exams:[],attempts:[],audit:[]});
 const backup=await createBackup(state,baseOptions);
 assert.equal(backup.counts.questions,100);
 assert.equal(backup.counts.students,0);
 assert.match(backup.checksum,/^sha256:[0-9a-f]{64}$/);
 const verified=await verifyBackup(backup,{mode:'demo'});
 assert.equal(verified.questions.length,100);
 assert.deepEqual(verified,state);
 const diff=diffBackup(state,backup);
 assert.equal(diff.summary.hasChanges,false);
 assert.equal(diff.summary.current.questions,100);
});

test('backup v2 — course-scoped verification blocks restoring a backup from another course',async()=>{
 const state=makeState();
 const backup=await createBackup(state,baseOptions);
 await assert.doesNotReject(()=>verifyBackup(backup,{mode:'demo',courseId:'HSB3102E'}));
 await assert.rejects(()=>verifyBackup(backup,{mode:'demo',courseId:'OTHER-COURSE'}),/belongs to course HSB3102E/);
 // Without a courseId the legacy behaviour is unchanged for callers that do not scope.
 await assert.doesNotReject(()=>verifyBackup(backup,{mode:'demo'}));
});

test('backup v2 — legacy v1 backups without course metadata cannot be restored into a scoped course',async()=>{
 const state=makeState({settings:{examiner:'Instructor',last_backup_export:null,language:'en',course_id:'HSB3102E'}});
 const v2=await createBackup(state,baseOptions);
 const v1={kind:BACKUP_KIND,schema_version:1,mode:'demo',app_version:'1.0.0',exported_at:'2026-01-01T00:00:00.000Z',state};
 await assert.doesNotReject(()=>verifyBackup(v1,{mode:'demo',courseId:'HSB3102E'}));
 await assert.rejects(()=>verifyBackup(v1,{mode:'demo',courseId:'OTHER-COURSE'}),/belongs to course HSB3102E/);
 const withoutCourse=C.clone(v1);
 delete withoutCourse.state.settings.course_id;
 delete withoutCourse.course_id;
 await assert.rejects(()=>verifyBackup(withoutCourse,{mode:'demo',courseId:'HSB3102E'}),/course metadata missing/);
 // A mismatched envelope and workspace state is treated as tampering.
 const mixed=C.clone(v2);
 mixed.course_id='OTHER-COURSE';
 // Recomputing the checksum does not hide a course mismatch between envelope and state.
 mixed.checksum=await checksumState(mixed.state);
 await assert.rejects(()=>verifyBackup(mixed,{mode:'demo'}),/does not match its workspace state/);
});
