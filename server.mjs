import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import ttsHandler from './netlify/functions/tts.mjs';
const root=path.dirname(fileURLToPath(import.meta.url));
/* Version comes from package.json at runtime; nothing here hardcodes a release number. */
const APP_VERSION=JSON.parse(await readFile(path.join(root,'package.json'),'utf-8')).version;
/* Optional: lets the local server serve a working TTS proxy exactly like production.
 * Absent means the pages keep an empty token and speech uses the browser voice. */
const APP_TTS_TOKEN=(process.env.APP_TTS_TOKEN||'').trim();
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.csv':'text/csv; charset=utf-8','.png':'image/png'};
const PORT=Number(process.env.PORT)||3000;
let starterQuestions=[];
try{
 const demoBank=JSON.parse(await readFile(path.join(root,'data','demo-bank.json'),'utf-8'));
 if(Array.isArray(demoBank?.questions))starterQuestions=demoBank.questions;
}catch{}
function questionToProjectorDTO(q,slot=1){
 if(!q)return null;
 return {
  type:'question',
  slot,
  total_slots:2,
  question_id:q.id||'DEMO-L01-A01',
  lecture_ids:Array.isArray(q.lecture_ids)&&q.lecture_ids.length?q.lecture_ids:[1],
  source_bank:q.source_bank||'',
  question_group:q.question_group||'A',
  difficulty_label:q.difficulty_label||(q.difficulty_band==='stretch'?'Nâng cao':'Chuẩn'),
  question_form:q.question_form||'',
  topic_vi:q.topic_vi||q.topic||'',
  integrated:!!q.integrated,
  title_en:q.title_en||'',
  title_vi:q.title_vi||'',
  case_intro_en:q.case_intro_en||'',
  case_intro_vi:q.case_intro_vi||'',
  task_en:q.task_en||'',
  task_vi:q.task_vi||'',
  tables:q.tables||[],
  glossary:q.glossary||[],
  prompt:q.prompt_vi||q.prompt_en||'',
  prompt_en:q.prompt_en||'',
  prompt_vi:q.prompt_vi||q.prompt_en||'',
  context:q.context||'',
  context_vi:q.context_vi||q.context||'',
  instructions:q.response_instructions||'',
  instructions_vi:q.response_instructions_vi||q.response_instructions||'',
  table:q.table||null,
  sql:q.optional_sql||'',
  diagram:q.diagram||null,
  time:{remaining:q.time_limit_seconds||120,end_at:null},
  paused:false,
  student_name:'Sinh viên mẫu 01',
  student_id:'DEMO001'
 };
}
const projectorRelay={
 byToken:new Map(),
 latestQuestion:starterQuestions.length?questionToProjectorDTO(starterQuestions[0],1):null,
 drawCursor:1
};
const server=createServer(async(req,res)=>{let requestPath=req.url||'/';try{
  const url=new URL(req.url,`http://localhost:${PORT}`);
  requestPath=url.pathname;
 if(url.pathname==='/api/projector-sync'){
  const token=(url.searchParams.get('token')||'').trim();
  if(req.method==='POST'){
   const chunks=[];for await(const chunk of req)chunks.push(chunk);
   const body=JSON.parse(Buffer.concat(chunks).toString('utf8')||'{}');
   const tok=(body.token||token||'').trim();
   if(body.action==='draw'&&starterQuestions.length){
    const q=starterQuestions[projectorRelay.drawCursor++%starterQuestions.length];
    const dto=questionToProjectorDTO(q,1);
    projectorRelay.latestQuestion=dto;
    if(tok)projectorRelay.byToken.set(tok,dto);
    res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
    res.end(JSON.stringify({ok:true,dto}));return;
   }
   if(body.dto&&(body.dto.type==='question'||body.dto.type==='rolling')){
    projectorRelay.latestQuestion=body.dto;
    if(tok)projectorRelay.byToken.set(tok,body.dto);
   }
   res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
   res.end(JSON.stringify({ok:true,dto:projectorRelay.latestQuestion}));return;
  }
  if(req.method==='GET'){
   const byTok=token?projectorRelay.byToken.get(token):null;
   const dto=(byTok&&(byTok.type==='question'||byTok.type==='rolling'))?byTok:projectorRelay.latestQuestion;
   res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
   res.end(JSON.stringify({ok:true,dto}));return;
  }
 }
 if(req.method==='POST'&&url.pathname==='/.netlify/functions/tts'){
  const chunks=[];for await(const chunk of req)chunks.push(chunk);
  // Forward every incoming header (not just content-type/origin) so the TTS handler
  // can see x-app-token like it would on Netlify. Node lowercases header names.
  const fwd={};for(const [k,v] of Object.entries(req.headers))if(typeof v==='string')fwd[k]=v;
  const proto=(fwd['x-forwarded-proto']||'http').split(',')[0].trim();
  const host=fwd['x-forwarded-host']||fwd.host||`localhost:${PORT}`;
  const request=new Request(`${proto}://${host}${url.pathname}`,{method:'POST',headers:fwd,body:Buffer.concat(chunks).toString('utf8')});
  const response=await ttsHandler(request);const headers={};response.headers.forEach((v,k)=>headers[k]=v);
  res.writeHead(response.status,headers);res.end(Buffer.from(await response.arrayBuffer()));return;
 }
 if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405);res.end();return;}
 let name=decodeURIComponent(url.pathname);if(name.endsWith('/'))name+='index.html';
 const file=path.resolve(root,'.'+name);if(!file.startsWith(root+path.sep)){res.writeHead(403);res.end();return;}
  if(!(await stat(file)).isFile()){const error=new Error('Not a file');error.code='EISDIR';throw error;}
 let body=await readFile(file);
 /* The source pages carry an empty tts-token placeholder; `npm run build` fills it in for
  * production. Do the same here so `npm start` behaves like the deployed site, otherwise
  * the local speaker silently falls back to the browser voice and looks broken. */
 if(APP_TTS_TOKEN&&path.extname(file)==='.html'&&body.includes('<meta name="tts-token"')){
  body=Buffer.from(String(body).replace(/<meta name="tts-token"[^>]*>/,`<meta name="tts-token" content="${APP_TTS_TOKEN.replace(/"/g,'&quot;')}">`),'utf8');
 }
 res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-HSB-App':`Oral-Exam-Studio-${APP_VERSION}`});res.end(req.method==='HEAD'?undefined:body);
  }catch(error){
   const code=error?.code||'UNKNOWN';const status=code==='ENOENT'||code==='ENOTDIR'?404:500;
   console.error('Request failed',{path:requestPath,code});
   if(res.headersSent){res.destroy();return;}
   res.writeHead(status,{'Content-Type':'text/plain; charset=utf-8'});res.end(status===404?'Not found':'Internal server error');
  }
});
server.on('error',e=>{console.error(`Cannot use port ${PORT}. Close another instance; do not change the port without a backup.`,e.message);process.exitCode=1;});
server.listen(PORT,'0.0.0.0',()=>console.log(`Open http://localhost:${PORT}/ - Ctrl+C to stop. Export a JSON backup after exams.`));
