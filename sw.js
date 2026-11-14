/* HSB3102E offline support. Network-first pages: prevent stale published UI. */
/* tools/build.mjs appends the package.json version to CACHE_PREFIX; no version literal lives here. */
const CACHE_PREFIX = 'hsb-oral-studio-v';
const CACHE = CACHE_PREFIX+'dev-v3';
const FILES=[
 './',
 './index.html',
 './projector.html',
 './roulette.html',
 './studio.html',
 './manifest.webmanifest',
 './icon.svg',
 './app/styles.css',
 './app/shell.css',
 './app/app.js',
 './app/assessment-quality.js',
 './app/casino-roll.js',
 './app/core.js',
 './app/course-bank.js',
 './app/courses.js',
 './app/db.js',
 './app/projector.js',
 './app/roulette-core.js',
 './app/roulette.js',
 './app/speech.js',
 './app/structured-quality.js',
 './app/xlsx.js',
 './data/demo-bank.json',
 './assets/apple-touch-icon.png',
 './assets/brand-mark-reverse.svg',
 './templates/questions_sample.csv',
 './templates/questions_sample.json',
 './templates/students_sample.csv'
];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>Promise.allSettled(FILES.map(file=>cache.add(file)))).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(Promise.all([
 caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('hsb-oral-studio-')&&k!==CACHE).map(k=>caches.delete(k)))),
 self.clients.claim()
])));
self.addEventListener('fetch',event=>{
 const request=event.request;
 const url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==self.location.origin||url.pathname.startsWith('/api/'))return;
 if(request.mode==='navigate'||request.destination==='document'){
  event.respondWith(fetch(request).then(response=>{
   if(response.ok){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(request,copy));}
   return response;
  }).catch(()=>caches.match(request,{ignoreSearch:true}).then(hit=>{
   if(hit)return hit;
   const p=new URL(request.url).pathname;
   const fallback=p.includes('projector.html')?'./projector.html':p.includes('roulette.html')?'./roulette.html':'./index.html';
   return caches.match(fallback);
  })));
  return;
 }
 event.respondWith(fetch(request).then(response=>{
  if(response.ok&&response.type==='basic'){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(request,copy));}
  return response;
 }).catch(()=>caches.match(request,{ignoreSearch:true})));
});
