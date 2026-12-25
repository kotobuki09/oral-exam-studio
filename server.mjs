import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import ttsHandler from './netlify/functions/tts.mjs';
const root=path.dirname(fileURLToPath(import.meta.url));
/* Version comes from package.json at runtime; nothing here hardcodes a release number. */
const APP_VERSION=JSON.parse(await readFile(path.join(root,'package.json'),'utf-8')).version;
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.csv':'text/csv; charset=utf-8','.png':'image/png','.webp':'image/webp'};
const PORT=Number(process.env.PORT)||3000;
/* Loopback only by default. The projector sync is same-browser (BroadcastChannel +
 * localStorage) from the instructor console to projector.html, so this server needs no
 * relay and no network exposure. Set HOST explicitly (for example HOST=0.0.0.0) only
 * when another device on a trusted, isolated exam-room LAN must load these pages.
 * Never bind every interface implicitly. */
const HOST=(process.env.HOST||'127.0.0.1').trim()||'127.0.0.1';
const server=createServer(async(req,res)=>{let requestPath=req.url||'/';try{
 const url=new URL(req.url,`http://localhost:${PORT}`);
 requestPath=url.pathname;
 /* Optional local parity with Netlify: the TTS function stays token-gated and no page
  * calls it from the browser. Nothing injects a token into HTML. */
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
 /* Match production builds: expose the running version for backup metadata and diagnostics. */
 if(path.extname(file)==='.html'&&body.includes('<meta name="app-version"'))body=Buffer.from(String(body).replace(/<meta name="app-version"[^>]*>/, `<meta name="app-version" content="${APP_VERSION}">`),'utf8');
 res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-HSB-App':`Oral-Exam-Studio-${APP_VERSION}`});res.end(req.method==='HEAD'?undefined:body);
 }catch(error){
  const code=error?.code||'UNKNOWN';const status=code==='ENOENT'||code==='ENOTDIR'?404:500;
  console.error('Request failed',{path:requestPath,code});
  if(res.headersSent){res.destroy();return;}
  res.writeHead(status,{'Content-Type':'text/plain; charset=utf-8'});res.end(status===404?'Not found':'Internal server error');
 }
});
server.on('error',e=>{console.error(`Cannot use port ${PORT}. Close another instance; do not change the port without a backup.`,e.message);process.exitCode=1;});
const shownHost=HOST==='127.0.0.1'||HOST==='::1'?'localhost':HOST;
server.listen(PORT,HOST,()=>console.log(`Open http://${shownHost}:${PORT}/ (listening on ${HOST}) - Ctrl+C to stop. Export a JSON backup after exams.`));
