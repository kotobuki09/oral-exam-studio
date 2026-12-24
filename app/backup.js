/* Backup format v2: pure, DOM-free helpers around the workspace state.
 *
 * The workspace record keeps its own SCHEMA_VERSION (v1); backups are versioned
 * separately. Legacy v1 backups look like
 *   {kind:'HSB3102E_ORAL_BACKUP', schema_version:1, mode, exported_at?, state}
 * and stay restorable. Format v2 keeps the same kind/mode/state and adds
 * course/app metadata, counts, and a SHA-256 checksum over canonical state JSON.
 * Checksum verification is async because Web Crypto's digest() is async.
 */
import {SCHEMA_VERSION, clone, assert, validateBackup, validateBackupState} from './core.js';

export const BACKUP_KIND='HSB3102E_ORAL_BACKUP';
export const BACKUP_VERSION=2;
const LEGACY_BACKUP_VERSION=SCHEMA_VERSION;
const COLLECTIONS=Object.freeze(['questions','students','exams','attempts','audit']);
const ENTITY_KEYS=Object.freeze({questions:'id',students:'student_id',exams:'id',attempts:'id'});
const CHECKSUM_PATTERN=/^sha256:[0-9a-f]{64}$/;
const MODE_ERROR='Demo and real backups cannot be mixed';

/* Deterministic JSON for checksum input and stable comparisons.
 * - Object keys are sorted lexicographically (UTF-16 code-unit order).
 * - Array order is preserved; JSON.stringify semantics apply to primitives.
 * - Object properties whose value is undefined/function/symbol are omitted,
 *   matching JSON persistence; non-finite numbers become null like JSON.
 * - Throws on circular structures rather than emitting unstable output. */
export function canonicalJSON(value){
 const stack=new Set();
 const encode=(value,inArray)=>{
  if(value===null)return 'null';
  const type=typeof value;
  if(type==='string'||type==='boolean')return JSON.stringify(value);
  if(type==='number')return Number.isFinite(value)?JSON.stringify(value):'null';
  if(type==='bigint')throw new TypeError('Cannot canonicalize BigInt values');
  if(type==='undefined'||type==='function'||type==='symbol')return inArray?'null':undefined;
  if(type!=='object')return undefined;
  if(stack.has(value))throw new TypeError('Cannot canonicalize circular structures');
  stack.add(value);
  try{
   if(Array.isArray(value)){
    const items=[];
    for(let i=0;i<value.length;i++){
     const encoded=encode(value[i],true);
     items.push(encoded===undefined?'null':encoded);
    }
    return '['+items.join(',')+']';
   }
   const keys=Object.keys(value).filter(key=>{
    const item=value[key];
    return item!==undefined&&typeof item!=='function'&&typeof item!=='symbol';
   }).sort();
   return '{'+keys.map(key=>JSON.stringify(key)+':'+encode(value[key],false)).join(',')+'}';
  }finally{stack.delete(value);}
 };
 const output=encode(value,false);
 if(output===undefined)throw new TypeError('Cannot canonicalize undefined value');
 return output;
}

/* Web Crypto is available on globalThis in browsers and Node 18+. The guarded
 * node:crypto fallback only helps a Node runtime whose global Web Crypto is
 * unavailable; it is never reached in a browser, where crypto.subtle exists. */
async function webCryptoApi(){
 if(globalThis.crypto?.subtle?.digest)return globalThis.crypto;
 if(typeof process!=='undefined'&&process.versions?.node){
  try{
   const nodeCrypto=await import('node:crypto');
   const webcrypto=nodeCrypto.webcrypto??nodeCrypto.default?.webcrypto;
   if(webcrypto?.subtle?.digest)return webcrypto;
  }catch{}
 }
 throw new Error('Web Crypto API is unavailable; backup checksums require crypto.subtle');
}

/* SHA-256 of canonical JSON for a workspace state. Prefixed for future agility:
 * `sha256:<lowercase hex>`. */
export async function checksumState(state){
 const canonical=canonicalJSON(state);
 const bytes=new TextEncoder().encode(canonical);
 const crypto=await webCryptoApi();
 const digest=await crypto.subtle.digest('SHA-256',bytes);
 const view=new Uint8Array(digest);
 let hex='';
 for(const byte of view)hex+=byte.toString(16).padStart(2,'0');
 return 'sha256:'+hex;
}

/* Counts derived from a workspace state's collection arrays. */
export function backupCounts(state){
 const counts={};
 for(const key of COLLECTIONS){
  const list=state?.[key];
  assert(Array.isArray(list),`Backup missing ${key}`);
  counts[key]=list.length;
 }
 return counts;
}

function emptyCounts(){return {questions:0,students:0,exams:0,attempts:0,audit:0};}

/** Create a v2 backup from a valid workspace state without mutating it. */
export async function createBackup(state,options={}){
 const opts=options??{};
 const mode=opts.mode;
 assert(typeof mode==='string'&&mode.length>0,'Backup mode is required');
 validateBackupState(state);
 const snapshot=clone(state);
 const resolvedCourseId=opts.courseId??snapshot.settings?.course_id??'';
 const courseId=typeof resolvedCourseId==='string'?resolvedCourseId:String(resolvedCourseId);
 const appVersion=opts.appVersion===undefined||opts.appVersion===null?'unknown':String(opts.appVersion);
 const exportedAt=opts.exportedAt===undefined||opts.exportedAt===null?new Date().toISOString():String(opts.exportedAt);
 const checksum=await checksumState(snapshot);
 return {
  kind:BACKUP_KIND,
  schema_version:BACKUP_VERSION,
  mode,
  course_id:courseId,
  app_version:appVersion,
  exported_at:exportedAt,
  counts:backupCounts(snapshot),
  checksum,
  state:snapshot
 };
}

function validateV2Envelope(backup){
 assert(typeof backup.mode==='string'&&backup.mode.length>0,'Backup mode missing');
 assert(typeof backup.checksum==='string'&&CHECKSUM_PATTERN.test(backup.checksum),'Backup checksum missing or invalid');
 assert(typeof backup.course_id==='string','Backup course_id missing');
 assert(typeof backup.app_version==='string'&&backup.app_version.trim().length>0,'Backup app_version missing');
 assert(typeof backup.exported_at==='string'&&backup.exported_at.trim().length>0,'Backup exported_at missing');
 assert(backup.counts&&typeof backup.counts==='object'&&!Array.isArray(backup.counts),'Backup counts missing');
 for(const key of COLLECTIONS)assert(Number.isInteger(backup.counts[key])&&backup.counts[key]>=0,`Backup counts.${key} invalid`);
}

function verifyCourseScope(backup,state,courseId){
 const declared=typeof backup.course_id==='string'&&backup.course_id.trim()?backup.course_id.trim():null;
 const stateCourse=typeof state?.settings?.course_id==='string'&&state.settings.course_id.trim()?state.settings.course_id.trim():null;
 if(declared&&stateCourse)assert(declared===stateCourse,'Backup course metadata does not match its workspace state');
 if(courseId===undefined||courseId===null||courseId==='')return;
 const actual=declared||stateCourse;
 assert(actual,`Backup course metadata missing; cannot restore into course ${String(courseId)}`);
 assert(actual===String(courseId),`Backup belongs to course ${actual}, not ${String(courseId)}`);
}
/** Verify a legacy v1 or v2 backup and return a defensive copy of its state.
 * `options.mode` is checked against the backup's mode when supplied; legacy
 * backups have no checksum, while v2 checksums are verified before the state
 * shape is accepted. The input backup is never mutated. */
export async function verifyBackup(backup,options={}){
 const opts=options??{};
 assert(backup&&typeof backup==='object'&&!Array.isArray(backup),'Invalid backup');
 assert(backup.kind===BACKUP_KIND,`Unsupported backup schema: expected ${BACKUP_KIND}`);
 const format=backup.schema_version;
 if(format===LEGACY_BACKUP_VERSION){
  validateBackup(backup,opts.mode===undefined?backup.mode:opts.mode);
  verifyCourseScope(backup,backup.state,opts.courseId);
  return clone(backup.state);
 }
 assert(format===BACKUP_VERSION,`Unsupported backup schema version ${format===undefined?'missing':format}; expected ${LEGACY_BACKUP_VERSION} or ${BACKUP_VERSION}`);
 assert(backup.state&&typeof backup.state==='object'&&!Array.isArray(backup.state),'Backup state missing');
 validateV2Envelope(backup);
 if(opts.mode!==undefined)assert(backup.mode===opts.mode,MODE_ERROR);
 const expected=await checksumState(backup.state);
 assert(backup.checksum===expected,'Backup checksum mismatch: backup state was modified or corrupted');
 const state=validateBackup(backup,backup.mode);
 verifyCourseScope(backup,state,opts.courseId);
 for(const key of COLLECTIONS){
  assert(backup.counts[key]===state[key].length,`Backup counts.${key} does not match state`);
 }
 return clone(state);
}

/** Upgrade a valid legacy v1 backup to v2. State and metadata are preserved
 * (exported_at, course_id, app_version, plus any extra fields), counts are
 * recomputed and a fresh checksum is produced. The input is not mutated. */
export async function upgradeBackupV1(backup,options={}){
 const opts=options??{};
 assert(backup&&typeof backup==='object'&&!Array.isArray(backup),'Invalid backup');
 assert(backup.schema_version===LEGACY_BACKUP_VERSION,`Only legacy backup schema version ${LEGACY_BACKUP_VERSION} can be upgraded (received ${backup.schema_version===undefined?'missing':backup.schema_version})`);
 validateBackup(backup,opts.mode===undefined?backup.mode:opts.mode);
 const state=clone(backup.state);
 const courseId=opts.courseId??(typeof backup.course_id==='string'?backup.course_id:null)??(typeof state.settings?.course_id==='string'?state.settings.course_id:'');
 const appVersion=opts.appVersion??(typeof backup.app_version==='string'&&backup.app_version?backup.app_version:'unknown');
 const exportedAt=opts.exportedAt??(typeof backup.exported_at==='string'&&backup.exported_at?backup.exported_at:new Date().toISOString());
 const upgraded=await createBackup(state,{mode:backup.mode,courseId,appVersion,exportedAt});
 const managed=new Set(['kind','schema_version','mode','course_id','app_version','exported_at','counts','checksum','state']);
 for(const [key,value] of Object.entries(backup)){
  if(!managed.has(key))upgraded[key]=clone(value);
 }
 if(opts.reason!==undefined&&opts.reason!==null)upgraded.rollback_reason=String(opts.reason);
 return upgraded;
}

/** Build a verify-able v2 snapshot of the current state before a destructive
 * action such as restore/reset. `exported_at` is always now; `reason` is kept
 * as optional `rollback_reason` metadata. */
export async function createRollbackSnapshot(state,options={}){
 const opts=options??{};
 const snapshot=await createBackup(state,{
  mode:opts.mode,
  courseId:opts.courseId,
  appVersion:opts.appVersion,
  exportedAt:new Date().toISOString()
 });
 if(opts.reason!==undefined&&opts.reason!==null)snapshot.rollback_reason=String(opts.reason);
 return snapshot;
}

/** Stable deep equality for JSON-like values; independent of object key order. */
export function stableEqual(a,b){
 if(Object.is(a,b))return true;
 if(typeof a!=='object'||a===null||typeof b!=='object'||b===null)return false;
 if(Array.isArray(a)!==Array.isArray(b))return false;
 if(Array.isArray(a)){
  if(a.length!==b.length)return false;
  return a.every((value,index)=>stableEqual(value,b[index]));
 }
 const keys=a=>Object.keys(a).filter(key=>{
  const value=a[key];
  return value!==undefined&&typeof value!=='function'&&typeof value!=='symbol';
 }).sort();
 const aKeys=keys(a),bKeys=keys(b);
 if(aKeys.length!==bKeys.length)return false;
 for(let i=0;i<aKeys.length;i++){
  if(aKeys[i]!==bKeys[i])return false;
  if(!stableEqual(a[aKeys[i]],b[bKeys[i]]))return false;
 }
 return true;
}

function diffEntityKey(item,index,field){
 if(item&&typeof item==='object'){
  const value=item[field];
  if(typeof value==='string'&&value.length)return value;
  if(typeof value==='number'&&Number.isFinite(value))return String(value);
 }
 return `#${index}`;
}

/* Deterministic audit key: use the audit entry's id when it has one; otherwise
 * `audit:<type>@<at>#<original array index>` (type/at stringified, blank when
 * absent). Audit records written by core.event carry unique ids, so the
 * fallback only applies to older/hand-written records. */
export function auditEntityKey(entry,index=0){
 if(entry&&typeof entry==='object'){
  if(typeof entry.id==='string'&&entry.id.length)return entry.id;
  if(typeof entry.id==='number'&&Number.isFinite(entry.id))return String(entry.id);
  const type=entry.type===undefined||entry.type===null?'':String(entry.type);
  const at=entry.at===undefined||entry.at===null?'':String(entry.at);
  return `audit:${type}@${at}#${index}`;
 }
 return `audit:#${index}`;
}

function keyedEntities(list,keyFn){
 const map=new Map();
 list.forEach((item,index)=>{
  const base=keyFn(item,index);
  let key=base, occurrence=1;
  while(map.has(key))key=`${base}#${occurrence++}`;
  map.set(key,item);
 });
 return map;
}

function diffCollection(currentList,backupList,keyFn){
 const current=keyedEntities(currentList,keyFn);
 const backup=keyedEntities(backupList,keyFn);
 const added=[],removed=[],changed=[];
 let unchanged=0;
 for(const [key,value] of backup){
  if(!current.has(key))added.push(key);
  else if(stableEqual(current.get(key),value))unchanged++;
  else changed.push(key);
 }
 for(const key of current.keys()){
  if(!backup.has(key))removed.push(key);
 }
 added.sort();removed.sort();changed.sort();
 return {added,removed,changed,unchanged,currentCount:current.size,backupCount:backup.size};
}

function resolveDiffState(value,label){
 assert(value&&typeof value==='object'&&!Array.isArray(value),`${label} must be a backup or workspace state`);
 const looksLikeBackup=value.kind!==undefined||(value.state!==undefined&&value.questions===undefined);
 const state=looksLikeBackup?value.state:value;
 assert(state&&typeof state==='object'&&!Array.isArray(state),`${label} state missing`);
 return state;
}

function stateCollection(state,key,label){
 const value=state[key];
 if(value===undefined||value===null)return [];
 assert(Array.isArray(value),`${label} ${key} must be an array`);
 return value;
}

/** Pure dry-run diff of restoring `backupOrState` over `currentState`.
 *
 * `backupOrState` may be a v1/v2 backup envelope (anything with a `state`
 * object) or a raw workspace state. Nothing is mutated and no checksum is
 * verified here (use verifyBackup for integrity).
 *
 * Each collection result contains sorted entity-key arrays:
 *   added   - present in the backup, absent from current (restore creates)
 *   removed - present in current, absent from the backup (restore deletes)
 *   changed - present in both but not deeply equal (restore overwrites)
 * Entity keys: questions.id, students.student_id, exams.id, attempts.id;
 * audit uses auditEntityKey() (id if present, else type@at#index).
 * `summary` carries UI-friendly totals and per-collection counts. */
export function diffBackup(currentState,backupOrState){
 const current=resolveDiffState(currentState,'Current state');
 const backup=resolveDiffState(backupOrState,'Backup');
 const result={};
 const currentCounts={},backupCounts={},collections={};
 let totalAdded=0,totalRemoved=0,totalChanged=0,totalUnchanged=0;
 for(const key of COLLECTIONS){
  const currentList=stateCollection(current,key,'Current state');
  const backupList=stateCollection(backup,key,'Backup');
  const keyFn=key==='audit'
   ?auditEntityKey
   :(item,index)=>diffEntityKey(item,index,ENTITY_KEYS[key]);
  const stats=diffCollection(currentList,backupList,keyFn);
  result[key]={added:stats.added,removed:stats.removed,changed:stats.changed};
  currentCounts[key]=stats.currentCount;
  backupCounts[key]=stats.backupCount;
  collections[key]={
   current:stats.currentCount,
   backup:stats.backupCount,
   added:stats.added.length,
   removed:stats.removed.length,
   changed:stats.changed.length,
   unchanged:stats.unchanged
  };
  totalAdded+=stats.added.length;
  totalRemoved+=stats.removed.length;
  totalChanged+=stats.changed.length;
  totalUnchanged+=stats.unchanged;
 }
 result.summary={
  hasChanges:totalAdded+totalRemoved+totalChanged>0,
  added:totalAdded,
  removed:totalRemoved,
  changed:totalChanged,
  unchanged:totalUnchanged,
  totals:{added:totalAdded,removed:totalRemoved,changed:totalChanged,unchanged:totalUnchanged},
  current:currentCounts,
  backup:backupCounts,
  collections
 };
 return result;
}

/** Lightweight synchronous summary for list/detail UI. Does not verify the
 * checksum; call verifyBackup for that. Counts are derived from `state` when
 * available, falling back to stored metadata counts. */
export function backupSummary(backup){
 const valid=backup&&typeof backup==='object'&&!Array.isArray(backup);
 if(!valid){
  return {
   kind:null,schema_version:null,format:'unknown',mode:null,course_id:null,app_version:null,
   exported_at:null,counts:emptyCounts(),stored_counts:null,checksum:null,
   checksum_algorithm:null,has_checksum:false,rollback_reason:null,state_schema_version:null
  };
 }
 const state=backup.state&&typeof backup.state==='object'&&!Array.isArray(backup.state)?backup.state:null;
 const counts=emptyCounts();
 let derived=false;
 if(state){
  for(const key of COLLECTIONS){
   if(Array.isArray(state[key])){counts[key]=state[key].length;derived=true;}
  }
 }
 if(!derived&&backup.counts&&typeof backup.counts==='object'){
  for(const key of COLLECTIONS)if(Number.isInteger(backup.counts[key])&&backup.counts[key]>=0)counts[key]=backup.counts[key];
 }
 const storedCounts=backup.counts&&typeof backup.counts==='object'&&!Array.isArray(backup.counts)
  ?Object.fromEntries(COLLECTIONS.map(key=>[key,Number.isInteger(backup.counts[key])?backup.counts[key]:null]))
  :null;
 const checksum=typeof backup.checksum==='string'?backup.checksum:null;
 const format=backup.schema_version===BACKUP_VERSION?'v2':backup.schema_version===LEGACY_BACKUP_VERSION?'v1':'unknown';
 return {
  kind:backup.kind??null,
  schema_version:backup.schema_version??null,
  format,
  mode:backup.mode??null,
  course_id:backup.course_id??(typeof state?.settings?.course_id==='string'?state.settings.course_id:null),
  app_version:backup.app_version??null,
  exported_at:backup.exported_at??null,
  counts,
  stored_counts:storedCounts,
  checksum,
  checksum_algorithm:checksum&&checksum.startsWith('sha256:')?'sha256':null,
  has_checksum:!!checksum,
  rollback_reason:backup.rollback_reason??null,
  state_schema_version:state?.schema_version??null
 };
}
