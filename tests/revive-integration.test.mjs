/**
 * Integration guarantees for the plan slices:
 * - application version metadata is stamped consistently for backups/diagnostics;
 * - backup v2 is wired into export, dry-run restore, and destructive workspace reset;
 * - removed relay/TTS-secret architecture is reflected in docs and tests;
 * - operational/accessibility docs and manifest exist and stay valid.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import * as C from '../app/core.js';
import {createBackup,verifyBackup} from '../app/backup.js';

const root=new URL('../',import.meta.url);
const read=p=>readFileSync(new URL(p,root),'utf8');
const appSource=read('app/app.js');
const buildSource=read('tools/build.mjs');
const serverSource=read('server.mjs');
const pages=['index.html','studio.html','projector.html','roulette.html'];

test('app-version metadata is present on every page and stamped by build and local server',()=>{
 for(const page of pages){
  const html=read(page);
  assert.match(html,/<meta name="app-version" content="">/,`${page} carries the version placeholder`);
 }
 assert.match(appSource,/meta\[name="app-version"\]/,'studio reads the stamped version');
 assert.match(buildSource,/app-version/,'production build stamps the version');
 assert.match(buildSource,/for\(const page of \['index\.html','roulette\.html','studio\.html','projector\.html'\]\)/,'all four pages are stamped');
 assert.match(serverSource,/app-version/,'local server stamps the version for parity');
 assert.match(serverSource,/APP_VERSION/,'server uses the package version');
});

test('backup v2 is wired into export and restore UI',()=>{
 assert.match(appSource,/import \{createBackup,verifyBackup,diffBackup,createRollbackSnapshot,backupSummary\} from '\.\/backup\.js';/);
 // Export creates a checksummed v2 backup and records metadata in the audit event.
 const exportStart=appSource.indexOf('async function exportBackup(){');
 const exportEnd=appSource.indexOf('function restore(){',exportStart);
 assert.ok(exportStart>0&&exportEnd>exportStart,'exportBackup is contiguous');
 const exportSlice=appSource.slice(exportStart,exportEnd);
 assert.match(exportSlice,/createBackup\(state,\{mode,courseId:COURSE_ID,appVersion:APP_VERSION,exportedAt:C\.now\(\)\}\)/);
 assert.match(exportSlice,/format:backup\.schema_version,checksum:backup\.checksum/);
 // Restore verifies integrity, computes a dry-run diff, and previews both before confirmation.
 const restoreStart=exportEnd;
 const restoreEnd=appSource.indexOf('async function flushFeedback(){',restoreStart);
 assert.ok(restoreEnd>restoreStart,'restore is contiguous');
 const restoreSlice=appSource.slice(restoreStart,restoreEnd);
 assert.match(restoreSlice,/verifyBackup\(raw,\{mode,courseId:COURSE_ID\}\)/);
 assert.match(restoreSlice,/backupSummary\(raw\)/);
 assert.match(restoreSlice,/diffBackup\(current,verifiedState\)/);
 assert.match(restoreSlice,/backupDiffText\(diff\)/);
 assert.match(restoreSlice,/summary\.has_checksum/);
 assert.match(restoreSlice,/dialog\.backup=raw;dialog\.backedUp=false;/);
 // Confirmation re-verifies, creates an automatic rollback snapshot, downloads it, then replaces state.
 const confirmStart=appSource.indexOf("if(act==='confirm-restore'){");
 const confirmEnd=appSource.indexOf("if(act==='save-settings')",confirmStart);
 const confirmSlice=appSource.slice(confirmStart,confirmEnd);
 assert.match(confirmSlice,/const verified=await verifyBackup\(b,\{mode,courseId:COURSE_ID\}\);/);
 assert.match(confirmSlice,/createRollbackSnapshot\(current,\{mode,courseId:COURSE_ID,appVersion:APP_VERSION,reason:'trước khi khôi phục bản sao'\}\)/);
 assert.match(confirmSlice,/Rollback_BeforeRestore/);
 assert.match(confirmSlice,/rollback_checksum:rollback\.checksum/);
 assert.match(confirmSlice,/C\.event\(next,'BACKUP_RESTORED'/);
 assert.match(confirmSlice,/\{replacementState:next\}/);
});

test('dashboard preflight reports backup freshness and storage diagnostics are wired',()=>{
 assert.match(appSource,/import \{mode,read,transact,initialize,channel,storageHealth\} from '\.\/db\.js';/);
 assert.match(appSource,/label:tr\('Bản sao lưu'\)/,'preflight includes a backup pill');
 assert.match(appSource,/const backupFresh=/);
 assert.match(appSource,/backupFresh,act:'nav',extra:'data-view="backup"'/);
 assert.match(appSource,/btn\(tr\('Kiểm tra lưu trữ'\),'storage-health','','small'\)/);
 const start=appSource.indexOf("if(act==='storage-health'){");
 const end=appSource.indexOf("if(act==='persist'){",start);
 assert.ok(start>0&&end>start,'storage-health action exists');
 const slice=appSource.slice(start,end);
 assert.match(slice,/await storageHealth\(\)/);
 assert.match(slice,/Tình trạng lưu trữ trình duyệt/);
});

test('destructive workspace reset creates a rollback snapshot before clearing',()=>{
 const start=appSource.indexOf("if(act==='confirm-reset-workspace'){");
 const end=appSource.indexOf('\n }',start);
 assert.ok(start>0&&end>start,'reset handler exists');
 const slice=appSource.slice(start,end);
 assert.match(slice,/createRollbackSnapshot\(current,\{mode,courseId:COURSE_ID,appVersion:APP_VERSION,reason:'trước khi làm trống dữ liệu'\}\)/);
 assert.match(slice,/Rollback_BeforeReset/);
 assert.match(slice,/rollback_checksum:rollback\.checksum/);
 assert.ok(slice.indexOf('createRollbackSnapshot')<slice.indexOf("C.event(next,'WORKSPACE_CLEARED'"),'snapshot is created before the clear event');
});

test('operational docs, runbook, accessibility, and decisions are present and linked',()=>{
 for(const file of ['docs/OPERATOR_RUNBOOK.md','docs/OPERATIONS.md','docs/ACCESSIBILITY.md','docs/DECISIONS.md']){
  assert.ok(existsSync(new URL(file,root)),`${file} exists`);
  assert.ok(read(file).trim().length>200,`${file} has substantive content`);
 }
 const readme=read('README.md');
 for(const link of ['docs/OPERATOR_RUNBOOK.md','docs/OPERATIONS.md','docs/ACCESSIBILITY.md','docs/DECISIONS.md']){
  assert.ok(readme.includes(link),`README links ${link}`);
 }
 const architecture=read('docs/ARCHITECTURE.md');
 const selfHosting=read('docs/SELF_HOSTING.md');
 const privacy=read('docs/PRIVACY.md');
 for(const [name,text] of [['README.md',readme],['docs/ARCHITECTURE.md',architecture],['docs/SELF_HOSTING.md',selfHosting],['docs/PRIVACY.md',privacy]]){
  assert.ok(!/Triple-Redundant|triple sync|real-time sync endpoints/i.test(text),`${name} no longer advertises the removed relay as active`);
  for(const line of text.split(/\r?\n/)){
   if(line.includes('/api/projector-sync')) assert.match(line,/former|removed|no |not /i,`${name} only mentions the relay as removed`);
  }
 }
 assert.match(selfHosting,/127\.0\.0\.1|loopback/i,'self-hosting documents the loopback default');
});

test('manifest references existing shipped files and declares installable metadata',()=>{
 const manifest=JSON.parse(read('manifest.webmanifest'));
 assert.equal(manifest.display,'standalone');
 assert.equal(manifest.start_url,'./index.html');
 assert.equal(manifest.scope,'./');
 assert.ok(manifest.name&&manifest.short_name&&manifest.description);
 assert.ok(Array.isArray(manifest.icons)&&manifest.icons.length>=2);
 for(const icon of manifest.icons){
  const target=String(icon.src).replace(/^\.\//,'');
  assert.ok(existsSync(new URL(target,root)),`icon ${target} exists`);
 }
 for(const shortcut of manifest.shortcuts||[]){
  const target=String(shortcut.url).replace(/^\.\//,'').split('#')[0];
  assert.ok(existsSync(new URL(target,root)),`shortcut target ${target} exists`);
 }
});

test('backup v2 round-trips a realistic demo-bank workspace including conversion reference rows',async()=>{
 const demo=JSON.parse(read('data/demo-bank.json'));
 const base=demo.questions[0];
 const conversion={...base,id:'CONV-REF-1',family_id:'F-CONV-REF-1',review_status:'APPROVED',conversion_required:true,prompt_en:'',prompt_vi:''};
 const state={
  schema_version:1,revision:3,created_at:'2026-01-01T00:00:00.000Z',updated_at:'2026-01-01T00:00:00.000Z',
  settings:{examiner:'Giảng viên',last_backup_export:null,language:'vi',course_id:'DEMO'},
  questions:[...demo.questions.map(q=>({...q,review_status:'APPROVED',approved_by:'DEMO ONLY'})),conversion],
  students:[{student_id:'DEMO001',full_name:'Sinh viên mẫu 01',class_name:'HSB-DEMO'}],
  exams:[],attempts:[],audit:[]
 };
 const backup=await createBackup(state,{mode:'demo',courseId:'DEMO',appVersion:'2.0.0',exportedAt:'2026-02-03T04:05:06.000Z'});
 assert.equal(backup.schema_version,2);
 assert.match(backup.checksum,/^sha256:[0-9a-f]{64}$/);
 const verified=await verifyBackup(backup,{mode:'demo'});
 assert.equal(verified.questions.length,demo.questions.length+1);
 assert.equal(verified.questions.at(-1).conversion_required,true);
});

test('security policy and changelog reflect the client-secret and relay removal',()=>{
 const security=read('SECURITY.md');
 assert.ok(!/Abuse of the token-gated text-to-speech/.test(security),'no stale browser-token TTS scope');
 assert.match(security,/credential|secret|backup|projector/i);
 const changelog=read('CHANGELOG.md');
 assert.match(changelog,/## \[Unreleased\]|## \[2\.1\.0\]/,'an unreleased section records current changes');
 assert.match(changelog,/projector-sync|projector relay/i);
});

test('destructive restore/reset flush pending feedback before reading state and surface failed writes',()=>{
 const restoreStart=appSource.indexOf("if(act==='confirm-restore'){");
 const restoreEnd=appSource.indexOf("if(act==='save-settings')",restoreStart);
 const restoreSlice=appSource.slice(restoreStart,restoreEnd);
 assert.ok(restoreSlice.indexOf('await flushFeedback();')>0,'restore flushes feedback');
 assert.ok(restoreSlice.indexOf('await flushFeedback();')<restoreSlice.indexOf('const b=dialog.backup;'),'flush happens before verification');
 assert.match(restoreSlice,/else C\.assert\(false,/,'failed restore write is surfaced');
 const resetStart=appSource.indexOf("if(act==='confirm-reset-workspace'){");
 const resetEnd=appSource.indexOf('\n }',resetStart);
 const resetSlice=appSource.slice(resetStart,resetEnd);
 assert.ok(resetSlice.indexOf('await flushFeedback();')>0,'reset flushes feedback');
 assert.ok(resetSlice.indexOf('await flushFeedback();')<resetSlice.indexOf('const current=await read();'),'flush happens before reading current state');
 assert.match(resetSlice,/else C\.assert\(false,/,'failed reset write is surfaced');
});

test('backup freshness is measured in milliseconds and rejects clock skew',()=>{
 assert.match(appSource,/lastBackupAge>=0&&lastBackupAge<=7\*86400000/,'freshness uses a millisecond window');
 assert.match(appSource,/lastBackupAge<0\?tr\('/,'backwards clock is labelled explicitly');
});
