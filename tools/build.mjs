import {mkdir,rm,cp,readFile,writeFile,readdir} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {validateVietnamesePayload} from '../app/course-bank.js';
import {QUESTION_HEADERS,questionToRow,toCSV,validateQuestion} from '../app/core.js';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const dist=path.join(root,'dist');
/* package.json is the only place a literal version lives. Everything else is stamped from it. */
const pkg=JSON.parse(await readFile(path.join(root,'package.json'),'utf-8'));
if(!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(pkg.version||''))throw Error(`package.json version is not semver: ${pkg.version}`);
/* Two build profiles share this file:
 *  - private: the 500-question HSB3102E source CSV is present;
 *  - public:  the source bank is absent and the synthetic demo bank becomes the starter bank. */
const sourcePath=path.join(root,'data','HSB3102E_500_Questions_Vietnamese.csv');
const hasPrivateBank=existsSync(sourcePath);
const publicBankPath=path.join(root,'data','public-bank.json');
const hasLegacyBank=existsSync(publicBankPath);
/** Stamp the package version into the service worker cache name so a release always busts the old cache.
 *  sw.js keeps only CACHE_PREFIX; the release name is built here from the single version literal. */
export function stampServiceWorker(source,version){
 const next=source.replace(/const CACHE = [^;]+;/,`const CACHE = CACHE_PREFIX+'${version}';`);
 if(next===source)throw Error('sw.js has no CACHE constant to stamp');
 return next;
}
await rm(dist,{recursive:true,force:true});await mkdir(dist);
for(const f of ['index.html','roulette.html','studio.html','manifest.webmanifest','projector.html','icon.svg','sw.js','assets','templates','_headers','robots.txt'])
 await cp(path.join(root,f),path.join(dist,f),{recursive:true});

/* app/ is copied selectively: the historical v2..v12 stylesheets are the INPUT to
 * tools/consolidate-css.mjs and are never loaded by a page, so they must not ship.
 * Only the generated sheets and the JS modules go to production. */
await mkdir(path.join(dist,'app'));
for(const f of await readdir(path.join(root,'app'))){
 if(f.endsWith('.css')&&f!=='styles.css'&&f!=='shell.css')continue;
 await cp(path.join(root,'app',f),path.join(dist,'app',f),{recursive:true});
}
if(!existsSync(path.join(dist,'app','styles.css')))throw Error('app/styles.css missing — run node tools/consolidate-css.mjs');
if(!existsSync(path.join(dist,'app','shell.css')))throw Error('app/shell.css missing — run node tools/page-css.mjs');
await mkdir(path.join(dist,'data'));
await cp(path.join(root,'data','demo-bank.json'),path.join(dist,'data','demo-bank.json'));
if(hasLegacyBank)await cp(publicBankPath,path.join(dist,'data','public-bank.json'));
const sourceCsv=hasPrivateBank?await readFile(sourcePath,'utf-8'):'';
let questionCount=0;
if(hasPrivateBank){
 const {createVietnameseBank}=await import('./vietnamese-bank.mjs');
 const {curateVietnameseBank}=await import('./select-vietnamese-bank.mjs');
 const reproducibleSelection=curateVietnameseBank(await readFile(path.join(root,'data','HSB3102E_800_Questions_Vietnamese.csv'),'utf-8'));
 if(reproducibleSelection.csv!==sourceCsv)throw Error('The checked-in 500-question CSV does not match the 800-question source selection.');
 const questionBank=createVietnameseBank(sourceCsv);
 validateVietnamesePayload(questionBank);
 const questions=questionBank.questions;
 questionCount=questions.length;
 await writeFile(path.join(dist,'data','curated-bank.json'),JSON.stringify(questionBank));
 await writeFile(path.join(dist,'data','HSB3102E_ExamBank_500_Import.json'),JSON.stringify({schema_version:1,course_id:'HSB3102E',questions},null,2));
 await writeFile(path.join(dist,'data','HSB3102E_ExamBank_500_Import.csv'),toCSV([QUESTION_HEADERS,...questions.map(questionToRow)]));
 await cp(sourcePath,path.join(dist,'data','HSB3102E_500_Questions_Vietnamese.csv'));
 const duplicateStems=new Map();
 for(const q of questions){const key=q.prompt_vi.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();duplicateStems.set(key,(duplicateStems.get(key)||0)+1);}
 const evidenceTables=questions.flatMap(q=>q.tables||[]);
 const summary={course_id:'HSB3102E',bank_version:1,total:questions.length,families:new Set(questions.map(q=>q.family_id)).size,
  by_lecture:Array.from({length:8},(_,i)=>({lecture:i+1,total:questions.filter(q=>q.lecture_ids.length===1&&q.lecture_ids[0]===i+1).length})),
  integrated:questions.filter(q=>q.integrated).length,evidence:questions.filter(q=>q.tables.length||q.context_vi).length,
  evidence_blocks:evidenceTables.length,data_tables:evidenceTables.filter(t=>t.kind==='data').length,
  schema_blocks:evidenceTables.filter(t=>t.kind==='schema').length,
  multi_table_questions:questions.filter(q=>q.tables.filter(t=>t.kind==='data').length>1).length,
  schema_only_questions:questions.filter(q=>q.tables.some(t=>t.kind==='schema')&&!q.tables.some(t=>t.kind==='data')).length,
  unparsed_evidence:questions.filter(q=>q.context_vi).length,
  parsed_tables:questions.filter(q=>q.tables.some(t=>t.kind==='data')).length,glossary:questions.filter(q=>q.glossary.length).length,
  sql:questions.filter(q=>q.optional_sql).length,model_answers:0,detailed_rubrics:0,
  sql_by_form:Object.fromEntries([...new Set(questions.map(q=>q.question_form))].map(form=>[form,questions.filter(q=>q.question_form===form&&q.optional_sql).length])),
  repeated_stem_groups:[...duplicateStems.values()].filter(count=>count>1).length,
  difficulty:Object.fromEntries([...new Set(questions.map(q=>q.difficulty_label))].map(label=>[label,questions.filter(q=>q.difficulty_label===label).length])),
  previous_attempts:'preserved as immutable snapshots; prior active questions are archived',
  demo_roster:'60 synthetic students; no names or grades from the lecturer CSV are included',
  source:'data/HSB3102E_500_Questions_Vietnamese.csv'};
 await writeFile(path.join(dist,'data','HSB3102E_ExamBank_500_QA.json'),JSON.stringify(summary,null,2));
 console.log(`HSB3102E Vietnamese bank: ${questions.length} questions, ${summary.families} A/B families, ${summary.integrated} integrated prompts.`);
 if(hasLegacyBank){
  const {auditLegacyBank,auditLegacyCSV}=await import('./curated/audit-legacy.mjs');
  const publicBank=JSON.parse(await readFile(publicBankPath,'utf-8'));
  const legacyAudit=auditLegacyBank(publicBank);
  if(legacyAudit.summary.total!==500||legacyAudit.summary.old_status_approved!==500)throw Error('Unexpected historical-question audit source');
  await writeFile(path.join(dist,'data','legacy-audit.json'),JSON.stringify(legacyAudit));
  await writeFile(path.join(dist,'data','legacy-audit.csv'),auditLegacyCSV(legacyAudit));
  console.log(`Legacy 500-item audit: ${legacyAudit.summary.missing_vi_prompts} missing Vietnamese, ${legacyAudit.summary.applied_requiring_fact_check} cases require explicit fact review.`);
 }
}else{
 /* Public starter profile: no private bank is present, so the synthetic demo bank becomes
  * the bundled starter bank. Nothing here reads HSB3102E source material. */
 const demo=JSON.parse(await readFile(path.join(root,'data','demo-bank.json'),'utf-8'));
 if(!Array.isArray(demo?.questions)||!demo.questions.length)throw Error('data/demo-bank.json has no questions');
 for(const q of demo.questions){
  const errors=validateQuestion(q);
  if(errors.length)throw Error(`demo question ${q.id} is invalid: ${errors.join('; ')}`);
 }
 questionCount=demo.questions.length;
 const starter={kind:'ORAL_EXAM_STARTER_V1',version:1,
  scope_note:'Synthetic starter questions for practice. Import your own bank to use the studio in a real exam.',
  questions:demo.questions};
 await writeFile(path.join(dist,'data','curated-bank.json'),JSON.stringify(starter));
 await writeFile(path.join(dist,'data','Starter_QuestionBank_Import.json'),JSON.stringify({schema_version:1,questions:demo.questions},null,2));
 await writeFile(path.join(dist,'data','Starter_QuestionBank_Import.csv'),toCSV([QUESTION_HEADERS,...demo.questions.map(questionToRow)]));
 console.log(`Starter bank: ${demo.questions.length} synthetic questions (no private bank bundled).`);
}
const swPath=path.join(dist,'sw.js');
await writeFile(swPath,stampServiceWorker(await readFile(swPath,'utf-8'),pkg.version));

/* Inject the TTS client token into every page that can speak: the instructor console
 * (index.html) and the projection screen (projector.html). Both call the same proxy.
 * The token is a shared secret between this static client and the TTS function; it is
 * NOT a provider API key (those stay in Netlify env). It is read from APP_TTS_TOKEN at
 * build time and never committed: the source pages carry an empty placeholder.
 * When the variable is absent the meta tag stays empty and speech falls back to the
 * browser's own voice synthesis, so the app works with no server voice configured. */
const ttsToken=process.env.APP_TTS_TOKEN||'';
if(ttsToken&&ttsToken.length<16)throw Error('APP_TTS_TOKEN must be at least 16 characters');
for(const page of ['index.html','roulette.html','studio.html','projector.html']){
 const pagePath=path.join(dist,page);
 const html=await readFile(pagePath,'utf-8');
 if(!html.includes('<meta name="tts-token"'))throw Error(`${page} is missing the tts-token meta placeholder`);
 await writeFile(pagePath,html.replace(/<meta name="tts-token"[^>]*>/,`<meta name="tts-token" content="${ttsToken.replace(/"/g,'&quot;')}">`));
}
console.log(`TTS proxy: ${ttsToken?'token injected into index.html, roulette.html, studio.html and projector.html':'no token (browser voice fallback)'}`);
console.log(`Oral Exam Studio v${pkg.version} Netlify build complete. Bank: ${questionCount} questions (${hasPrivateBank?'private HSB3102E profile':'public starter profile'}); demo roster is synthetic and no lecturer grades are shipped.`);
