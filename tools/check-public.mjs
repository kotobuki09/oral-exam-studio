/** Fails if the working tree contains a roster, a grade file or a private bank. */
import {readdir,readFile,stat} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const forbidden=/(^|[\\/])(roster|grades?|backup)[^\\/]*\.(csv|json|xlsx?)$|HSB3102E_|public-bank\.json|curated-bank\.json|question-bank\.(csv|json)$/i;
const walk=async dir=>{const hits=[];for(const e of await readdir(dir,{withFileTypes:true})){
 if(['node_modules','.git','dist','public-release'].includes(e.name))continue;
 const full=path.join(dir,e.name);
 if(e.isDirectory())hits.push(...await walk(full));else hits.push(path.relative(root,full));}
 return hits;};
const files=await walk(root);
const bad=files.filter(f=>forbidden.test(f.replaceAll('\\','/')));
if(bad.length){console.error('Forbidden file in the public tree:\n'+bad.join('\n'));process.exit(1);}
for(const f of files){
 if(!/\.(js|mjs|json|md|html|css|yml|txt)$/.test(f))continue;
 const text=await readFile(path.join(root,f),'utf8');
 if(/(gh[pousr]_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16})/.test(text)){
  console.error('Possible secret in '+f);process.exit(1);}
}
console.log('check-public: '+files.length+' files, no roster, no private bank, no secrets.');
