import {clone, now, event, assert, SCHEMA_VERSION} from './core.js';
import {COURSE_ID,DEFAULT_COURSE,currentCourse} from './courses.js';
export const mode = new URLSearchParams(location.search).get('demo')==='1'?'demo':'real';
/* One constant owns the on-disk schema version. Bump it here and add a matching
   step to migrate(); the workspace record's schema_version is the data version. */
export const DB_VERSION = 1;
export const STORE = 'workspace';
const dbName = () => COURSE_ID===DEFAULT_COURSE.id?`hsb3102e-oral-${mode}-v1`:`oral-studio-${COURSE_ID}-${mode}-v1`;
let connection;
/* Migration hook: bring a stored state from `from` up to `to`. Runs inside the
   upgrade transaction, so a throw rolls the whole upgrade back. Exported so the
   tests can drive it directly. */
export function migrate(state, from, to = SCHEMA_VERSION) {
 if (state == null) return state;
 const current = Number.isInteger(state.schema_version) ? state.schema_version : 0;
 for (let v = current; v < to; v++) {
  if (v === 0) { state.schema_version = 1; } // v0 -> v1: the record predates schema_version.
 }
 assert(state.schema_version === to, `Unsupported workspace schema ${current}; this build reads v${to}`);
 return state;
}
export async function openDB(){
 if(connection)return connection;
 connection=await new Promise((resolve,reject)=>{
  const req=indexedDB.open(dbName(),DB_VERSION);
  req.onupgradeneeded=event=>{
   const db=req.result;
   if(!db.objectStoreNames.contains(STORE))db.createObjectStore(STORE,{keyPath:'id'});
   // Migrate any existing root record in the same versionchange transaction.
   const store=req.transaction.objectStore(STORE);
   const get=store.get('main');
   get.onsuccess=()=>{try{
    if(get.result?.state){get.result.state=migrate(get.result.state,event.oldVersion,DB_VERSION);store.put(get.result);}
   }catch(e){req.transaction.abort();reject(e);}};
  };
  // Another tab holds the old connection open: report it instead of hanging forever.
  req.onblocked=()=>{connection=null;reject(new Error('Another tab is using an older version of this workspace. Close the other tabs and reload.'));};
  req.onsuccess=()=>{req.result.onversionchange=()=>{req.result.close();connection=null;};resolve(req.result);};
  req.onerror=()=>{connection=null;reject(req.error);};
 });return connection;
}
/** Drop the cached connection (tests and version-change recovery). The next call reopens. */
export async function closeDB(){
 if(!connection)return;
 try{connection.close();}catch{}
 connection=null;
}
export async function read(){
 const db=await openDB();return new Promise((res,rej)=>{const t=db.transaction(STORE,'readonly'),r=t.objectStore(STORE).get('main');r.onsuccess=()=>res(r.result?.state??null);r.onerror=()=>rej(r.error);});
}
/* Every write rereads the root record in one overlapping readwrite transaction.
   IndexedDB serializes these transactions across tabs. No await is allowed inside fn. */
export async function transact(fn){
 const db=await openDB();
 return new Promise((resolve,reject)=>{
  const t=db.transaction(STORE,'readwrite');const store=t.objectStore(STORE);let result,error;
  const req=store.get('main');
  req.onsuccess=()=>{try{
   const state=req.result?.state??null;result=fn(state);
   assert(!(result instanceof Promise),'Transaction callback must be synchronous');
   const next=result?.replacementState??state;
   assert(next,'Workspace not initialized');next.revision=(next.revision||0)+1;next.updated_at=now();
   store.put({id:'main',state:next});
  }catch(e){error=e;try{t.abort();}catch{}}};
  t.oncomplete=()=>{channel.postMessage({type:'changed'});resolve(result?.value??result);};
  t.onabort=()=>reject(error??t.error??new Error('Transaction aborted; no data saved'));
  // Any failed request aborts the transaction: a partial write must never report success.
  t.onerror=()=>{error=error??t.error??new Error('Transaction failed; no data saved');try{t.abort();}catch{}};
 });
}
export const channel=new BroadcastChannel(`hsb-workspace-${COURSE_ID}-${mode}`);
export async function initialize(bank){
 return transact(s=>{if(s)return {value:false};
  const state={schema_version:SCHEMA_VERSION,revision:0,created_at:now(),updated_at:now(),settings:{examiner:'Gi\u1ea3ng vi\u00ean',last_backup_export:null,language:'en',course_id:COURSE_ID},questions:clone(bank).map(q=>({...q,review_status:mode==='demo'?'APPROVED':'DRAFT',approved_by:mode==='demo'?'DEMO ONLY':undefined})),students:[],exams:[],attempts:[],audit:[]};
  if(mode==='demo'&&COURSE_ID===DEFAULT_COURSE.id){
   for(let i=1;i<=20;i++)state.students.push({student_id:`DEMO${String(i).padStart(3,'0')}`,full_name:`Sinh vi\u00ean m\u1eabu ${String(i).padStart(2,'0')}`,class_name:'HSB-DEMO'});
   state.exams.push({id:'exam-demo',name:'Gi\u1eefa k\u1ef3 - L\u1edbp th\u1eed nghi\u1ec7m',class_name:'HSB-DEMO',lectures:[1,2,3,4,5,6,7,8],difficulty:['standard'],allow_same_lecture:false,allow_reuse:false,integrated:false,time_limit_seconds:120,created_at:now()});
  }
  event(state,'INITIALIZED',{mode,question_count:state.questions.length});return {replacementState:state,value:true};
 });
}
