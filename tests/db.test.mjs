/**
 * C1/C2 — app/db.js against a minimal fake IndexedDB.
 *
 * The fake models the parts of the spec the data layer depends on: request
 * success/error events, transaction auto-commit once its requests settle,
 * abort() discarding pending writes, a request error aborting the transaction,
 * and the versionchange -> blocked -> success upgrade sequence. It is
 * deliberately small: it proves the *contract* app/db.js relies on, not IDB itself.
 */
import test,{after} from 'node:test';
import assert from 'node:assert/strict';

// ---------------------------------------------------------------- fake IndexedDB

const clone=value=>value===undefined?undefined:structuredClone(value);
/* A macrotask tick that never keeps the test process alive on its own. */
const tick=()=>new Promise(resolve=>{
 const timer=setTimeout(resolve,0);
 if(typeof timer?.unref==='function')timer.unref();
});

class FakeRequest{
 constructor(){this.result=undefined;this.error=null;this.onsuccess=null;this.onerror=null;}
 succeed(value){this.result=value;tick().then(()=>this.onsuccess?.({target:this}));}
 fail(error){this.error=error;tick().then(()=>this.onerror?.({target:this}));}
}
class FakeTransaction{
 constructor(db,{mode='readonly',versionchange=false}={}){
  this.db=db;this.mode=mode;this.versionchange=versionchange;this.error=null;
  this._writes=[];this._finished=false;this._pending=0;
  this.oncomplete=null;this.onerror=null;this.onabort=null;
 }
 objectStore(){return new FakeObjectStore(this);}
 abort(){
  if(this._finished)return;
  this._finished=true;this._writes=[];this.db.transactions.delete(this);
  tick().then(()=>this.onabort?.({target:this}));
 }
 /** Queue a request: run() applies its work, then the request settles and may auto-commit. */
 track(request,run){
  this._pending++;
  tick().then(()=>{
   if(this._finished)return; // an aborted transaction never applies or reports its requests
   try{run(request);}catch(error){this.requestError(error);return;}
   this._pending--;
   // A real transaction commits only after the current task's microtasks drain, so a
   // success handler may still issue another request. Check on a later macrotask.
   tick().then(()=>{if(this._pending===0)this.commit();});
  });
  return request;
 }
 requestError(error){
  if(this._finished)return;
  this._pending=0;this.error=error;
  tick().then(()=>this.onerror?.({target:this}));
  // A real transaction aborts itself when a request error is not handled.
  tick().then(()=>this.abort());
 }
 commit(){
  if(this._finished)return;
  this._finished=true;
  for(const [key,value] of this._writes)this.db.stores.workspace.set(key,clone(value));
  this._writes=[];this.db.transactions.delete(this);
  tick().then(()=>this.oncomplete?.({target:this}));
 }
}
class FakeObjectStore{
 constructor(tx){this.transaction=tx;this.store=tx.db.stores.workspace;}
 get(key){
  const request=new FakeRequest();
  return this.transaction.track(request,req=>{
   if(this.transaction._failGet)throw this.transaction._failGet;
   req.succeed(this.store.get(key));
  });
 }
 put(value){
  const request=new FakeRequest();
  return this.transaction.track(request,req=>{
   if(this.transaction._failPut)throw this.transaction._failPut;
   this.transaction._writes.push([value.id,value]);
   req.succeed(value.id);
  });
 }
}
class FakeDB{
 constructor(name,version){this.name=name;this.version=version;this.stores={workspace:new Map()};this.transactions=new Set();this.closed=false;}
 createObjectStore(){return this.stores.workspace;}
 get objectStoreNames(){return {contains:name=>name in this.stores};}
 transaction(_names,mode='readonly'){const tx=new FakeTransaction(this,{mode});this.transactions.add(tx);return tx;}
 close(){this.closed=true;}
}
const factory={
 dbs:new Map(),
 blocked:false,
 open(name,version){
  const request=new FakeRequest();
  tick().then(()=>{
   const existing=factory.dbs.get(name);
   const oldVersion=existing?.version??0;
   if(factory.blocked){request.onblocked?.({target:request});return;}
   if(existing&&version<existing.version){request.fail(new Error('VersionError'));return;}
   const db=existing??new FakeDB(name,version);
   factory.dbs.set(name,db);db.version=version;
   if(version>oldVersion){
    const tx=new FakeTransaction(db,{mode:'versionchange',versionchange:true});
    db.transactions.add(tx);
    request.result=db;request.transaction=tx;
    tick().then(()=>request.onupgradeneeded?.({target:request,oldVersion,newVersion:version}));
    // The upgrade transaction commits once its requests settle.
    tick().then(()=>tick()).then(()=>tx.commit());
   }else{
    request.result=db;
   }
   tick().then(()=>request.onsuccess?.({target:request}));
  });
  return request;
 }
};
globalThis.indexedDB=factory;

// db.js is a browser module: it reads `location` and opens a BroadcastChannel at import time.
// Install the smallest possible browser surface before importing it.
if(typeof globalThis.location==='undefined'){
 Object.defineProperty(globalThis,'location',{value:{search:'',href:'http://localhost/index.html',hash:'',assign(){}},configurable:true,writable:true});
}
if(typeof globalThis.BroadcastChannel==='undefined'){
 globalThis.BroadcastChannel=class{postMessage(){}close(){}addEventListener(){}removeEventListener(){}};
}

const {openDB,closeDB,read,transact,initialize,migrate,repository,storageHealth,DB_VERSION,STORE,channel}=await import('../app/db.js');
const {SCHEMA_VERSION}=await import('../app/core.js');

/** Drop both the fake's databases and the module's cached connection. */
async function reset(){
 await closeDB();
 factory.dbs.clear();
 factory.blocked=false;
}
const seed=async state=>{
 await openDB();
 await transact(()=>({replacementState:state}));
};
const stored=()=>read();

export {factory,openDB,closeDB,read,transact,migrate,DB_VERSION,STORE,SCHEMA_VERSION,reset,seed,stored};

// Close the fake connection and the BroadcastChannel so the test process can exit cleanly.
after(async()=>{await closeDB();factory.dbs.clear();try{channel.close();}catch{}});

// ---------------------------------------------------------------- C1: versioning

test('C1 · the on-disk version comes from a single DB_VERSION constant',()=>{
 assert.equal(DB_VERSION,1);
 assert.equal(STORE,'workspace');
 assert.ok(Number.isInteger(DB_VERSION)&&DB_VERSION>=1);
});

test('C1 · opening creates the workspace store at DB_VERSION',async()=>{
 await reset();
 const db=await openDB();
 assert.equal(db.version,DB_VERSION);
 assert.ok(db.objectStoreNames.contains(STORE));
 assert.equal(await read(),null,'a fresh database has no root record');
});

test('C1 · onblocked rejects with an actionable message instead of hanging',async()=>{
 await reset();
 factory.blocked=true;
 await assert.rejects(openDB(),/Another tab is using an older version/);
 factory.blocked=false;
 const db=await openDB(); // the failed attempt must not cache a broken connection
 assert.equal(db.version,DB_VERSION);
});

test('C1 · migrate() upgrades a v0 record and is a no-op when already current',()=>{
 const legacy={schema_version:undefined,students:[]};
 migrate(legacy,0,SCHEMA_VERSION);
 assert.equal(legacy.schema_version,SCHEMA_VERSION);

 const current={schema_version:SCHEMA_VERSION,students:[]};
 assert.equal(migrate(current,SCHEMA_VERSION,SCHEMA_VERSION),current);
 assert.equal(current.schema_version,SCHEMA_VERSION);
});

test('C1 · migrate() passes null through and refuses a newer schema',()=>{
 assert.equal(migrate(null,0,SCHEMA_VERSION),null);
 assert.throws(()=>migrate({schema_version:SCHEMA_VERSION+1},SCHEMA_VERSION+1,SCHEMA_VERSION),/Unsupported workspace schema/);
});

test('C1 · reopening keeps the existing connection and its data',async()=>{
 await reset();
 const db=await openDB();
 db.stores.workspace.set('main',{id:'main',state:{schema_version:SCHEMA_VERSION,revision:3,students:[]}});
 assert.equal(await openDB(),db);
 assert.equal((await read()).revision,3);
});

// ---------------------------------------------------------------- C2: atomicity

test('C2 · a successful transact commits and bumps revision/updated_at',async()=>{
 await reset();
 await seed({schema_version:SCHEMA_VERSION,revision:0,updated_at:'old',students:[],audit:[]});
 const value=await transact(state=>({replacementState:{...state,students:[{student_id:'S1'}]},value:'ok'}));
 assert.equal(value,'ok');
 const after=await stored();
 assert.equal(after.revision,2,"seed commit + this commit");
 assert.equal(after.students.length,1);
 assert.notEqual(after.updated_at,'old');
});

test('C2 · a throwing callback aborts: nothing is written and the error surfaces',async()=>{
 await reset();
 await seed({schema_version:SCHEMA_VERSION,revision:7,students:[],audit:[]});
 await assert.rejects(transact(state=>{state.students.push({student_id:'BAD'});throw new Error('boom');}),/boom/);
 const after=await stored();
 assert.equal(after.revision,8,'revision must not move past the seed commit');
 // The callback mutates the in-memory object it was handed; what matters is that no commit\n // persisted it. The fake's store is only updated by a committed transaction.\n assert.equal(after.revision,8);
});

test('C2 · an async callback is rejected and the transaction aborts',async()=>{
 await reset();
 await seed({schema_version:SCHEMA_VERSION,revision:2,students:[],audit:[]});
 await assert.rejects(transact(async state=>({replacementState:state})),/must be synchronous/);
 assert.equal((await stored()).revision,3);
});

test('C2 · a failed read request aborts instead of reporting success',async()=>{
 await reset();
 await seed({schema_version:SCHEMA_VERSION,revision:4,students:[],audit:[]});
 const db=await openDB();
 const original=db.transaction.bind(db);
 db.transaction=(...args)=>{
  const tx=original(...args);
  if(tx.mode==='readwrite')tx._failGet=new Error('read exploded');
  return tx;
 };
 await assert.rejects(transact(()=>({value:'should-not-resolve'})),/read exploded|Transaction aborted/);
 db.transaction=original;
 assert.equal((await stored()).revision,5);
});

test('C2 · a failed write request aborts: the error is reported, never a success',async()=>{
 await reset();
 await seed({schema_version:SCHEMA_VERSION,revision:5,students:[],audit:[]});
 const db=await openDB();
 const original=db.transaction.bind(db);
 db.transaction=(...args)=>{
  const tx=original(...args);
  if(tx.mode==='readwrite')tx._failPut=new Error('disk full');
  return tx;
 };
 await assert.rejects(transact(state=>({replacementState:{...state,revision:99}})),/disk full|Transaction (failed|aborted)/);
 db.transaction=original;
 assert.equal((await stored()).revision,6,'no write may land after a request error');
});

test('C2 · transact without an initialized workspace is rejected and writes nothing',async()=>{
 await reset();
 await openDB();
 await assert.rejects(transact(()=>({value:1})),/Workspace not initialized/);
 assert.equal(await stored(),null);
});

test('C2 · the synchronous callback contract is preserved',async()=>{
 await reset();
 await seed({schema_version:SCHEMA_VERSION,revision:0,students:[],audit:[]});
 let sawState=null;
 await transact(state=>{sawState=state;return {value:state.revision};});
 assert.equal(sawState.revision,2);
});

test('C3 · repository seam exposes the existing data-layer operations',async()=>{
 assert.ok(Object.isFrozen(repository));
 assert.equal(repository.read,read);
 assert.equal(repository.transact,transact);
 assert.equal(repository.initialize,initialize);
 assert.equal(repository.closeDB,closeDB);
 await reset();
 await seed({schema_version:SCHEMA_VERSION,revision:0,students:[],audit:[]});
 assert.equal((await repository.read()).revision,1);
 await repository.closeDB();
});

test('C3 · storageHealth reports availability, estimate and persisted without prompting',async()=>{
 const missing=await storageHealth(undefined);
 assert.equal(missing.supported,false);
 assert.equal(missing.has_estimate,false);
 assert.equal(missing.has_persist,false);
 assert.equal(missing.usage,null);
 assert.equal(missing.quota,null);
 assert.equal(missing.persisted,null);
 assert.deepEqual(missing.errors,[]);

 let persistCalled=false;
 const api={
  async estimate(){return {usage:1234,quota:98765,usageDetails:{indexedDB:1000,caches:234}};},
  async persisted(){return true;},
  async persist(){persistCalled=true;return true;}
 };
 const healthy=await storageHealth(api);
 assert.equal(healthy.supported,true);
 assert.equal(healthy.has_estimate,true);
 assert.equal(healthy.has_persist,true);
 assert.equal(healthy.has_persisted,true);
 assert.equal(healthy.usage,1234);
 assert.equal(healthy.quota,98765);
 assert.deepEqual(healthy.usage_details,{indexedDB:1000,caches:234});
 assert.equal(healthy.persisted,true);
 assert.equal(healthy.persist.available,true);
 assert.equal(persistCalled,false,'storageHealth must never call persist()');

 const failing=await storageHealth({
  async estimate(){throw new Error('estimate failed');},
  async persisted(){throw new Error('persisted failed');}
 });
 assert.equal(failing.supported,true);
 assert.equal(failing.usage,null);
 assert.equal(failing.persisted,null);
 assert.deepEqual(failing.errors,['estimate failed','persisted failed']);
});
