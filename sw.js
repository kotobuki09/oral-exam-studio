/* HSB3102E offline support. Core files and page shells are stable until an explicit update. */
/* tools/build.mjs appends the package.json version to CACHE_PREFIX; no version literal lives here. */
const CACHE_PREFIX = 'hsb-oral-studio-v';
const CACHE = CACHE_PREFIX+'dev-v19';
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
 './app/backup.js',
 './app/casino-roll.js',
 './app/core.js',
 './app/course-bank.js',
 './app/courses.js',
 './app/db.js',
 './app/motion.js',
 './app/projector.js',
 './app/projector-sync.js',
 './app/roulette-core.js',
 './app/roulette.js',
 './app/speech.js',
 './app/structured-quality.js',
 './app/xlsx.js',
 './app/wordmark.js',
 './app/i18n.js',
 './app/vendor/lenis.js',
 './app/vendor/motion.js',
 './data/demo-bank.json',
 './assets/apple-touch-icon.png',
 './assets/panels.webp','./assets/manga.webp','./assets/waves.svg','./assets/seal.svg','./assets/forest.webp','./assets/fonts/lora-latin-700-normal.woff2','./assets/fonts/lora-vietnamese-700-normal.woff2',
 './assets/komorebi-countryside.webp',
 './assets/cover-hero.webp','./assets/cover-hero-hd.webp','./assets/cover-bank.webp','./assets/cover-bank-hd.webp','./assets/cover-exam.webp','./assets/cover-exam-hd.webp','./assets/cover-grades.webp','./assets/cover-grades-hd.webp',
 './assets/brand-mark-reverse.svg',
 './assets/fonts/be-vietnam-pro-latin-400-normal.woff2',
 './assets/fonts/be-vietnam-pro-latin-500-normal.woff2',
 './assets/fonts/be-vietnam-pro-latin-600-normal.woff2',
 './assets/fonts/be-vietnam-pro-latin-700-normal.woff2',
 './assets/fonts/be-vietnam-pro-latin-800-normal.woff2',
 './assets/fonts/be-vietnam-pro-vietnamese-400-normal.woff2',
 './assets/fonts/be-vietnam-pro-vietnamese-500-normal.woff2',
 './assets/fonts/be-vietnam-pro-vietnamese-600-normal.woff2',
 './assets/fonts/be-vietnam-pro-vietnamese-700-normal.woff2',
 './assets/fonts/be-vietnam-pro-vietnamese-800-normal.woff2',
 './assets/fonts/ibm-plex-mono-latin-400.woff2',
 './assets/fonts/ibm-plex-mono-vietnamese-400.woff2',
 './assets/fonts/ibm-plex-mono-latin-500.woff2',
 './assets/fonts/ibm-plex-mono-vietnamese-500.woff2',
 './assets/fonts/ibm-plex-mono-latin-600.woff2',
 './assets/fonts/ibm-plex-mono-vietnamese-600.woff2',
 './templates/questions_sample.csv',
 './templates/questions_sample.json',
 './templates/students_sample.csv'
];
const CORE_URLS=new Set(FILES.map(file=>new URL(file,self.location.origin).pathname));
/* Install caches every core file or fails as a whole, so a partial cache can never be
 * served offline. The new worker never calls skipWaiting() here: during an exam the
 * running version stays in control until the operator confirms the update in the app,
 * which posts {type:'SKIP_WAITING'} to the waiting worker. */
self.addEventListener('install',event=>event.waitUntil(
 caches.open(CACHE).then(cache=>Promise.all(FILES.map(file=>cache.add(file))))
));
/* Explicit update handshake only: the waiting worker activates when, and only when,
 * the page tells it to. Nothing activates a new version automatically mid-exam. */
self.addEventListener('message',event=>{
 if(event.data&&event.data.type==='SKIP_WAITING')event.waitUntil(self.skipWaiting());
});
self.addEventListener('activate',event=>event.waitUntil(Promise.all([
 caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('hsb-oral-studio-')&&k!==CACHE).map(k=>caches.delete(k)))),
 self.clients.claim()
])));
self.addEventListener('fetch',event=>{
 const request=event.request;
 const url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==self.location.origin||url.pathname.startsWith('/api/'))return;
 const cached=()=>caches.open(CACHE).then(cache=>cache.match(request,{ignoreSearch:true}));
 const remember=response=>{
  if(response.ok&&response.type==='basic'){
   const copy=response.clone();
   caches.open(CACHE).then(cache=>cache.put(request,copy));
  }
  return response;
 };
 const navigationFallback=()=>{
  const path=url.pathname;
  const fallback=path.includes('projector.html')?'./projector.html':path.includes('roulette.html')?'./roulette.html':'./index.html';
  return cached().then(hit=>hit||caches.open(CACHE).then(cache=>cache.match(new URL(fallback,self.location.origin).href)));
 };
 if(request.mode==='navigate'||request.destination==='document'){
  event.respondWith(cached().then(hit=>hit||fetch(request).then(remember)).catch(()=>navigationFallback()));
  return;
 }
 if(CORE_URLS.has(url.pathname)){
  event.respondWith(cached().then(hit=>hit||fetch(request).then(remember).catch(()=>undefined)));
  return;
 }
 event.respondWith(fetch(request).then(remember).catch(cached));
});
