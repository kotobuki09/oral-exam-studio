/**
 * Course registry. Local course metadata is not uploaded; each course is given
 * a separate IndexedDB workspace. HSB3102E keeps its original database name.
 */
const CATALOG_KEY = 'oral-studio-course-catalog-v11';
const ACTIVE_KEY = 'oral-studio-active-course-v11';
export const DEFAULT_COURSE = Object.freeze({
 id:'DEMO', title:'Oral Exam Studio — Starter Course', school:'DEMO',
 topics:[
  'Course orientation','Core concepts','Asking good questions','Evidence and examples',
  'Working with data','Common mistakes','Review and reflection','Synthesis and next steps'
 ]
});
const storage={
 get(key){try{return typeof localStorage==='undefined'?null:localStorage.getItem(key);}catch{return null;}},
 set(key,value){try{if(typeof localStorage==='undefined')throw Error('Storage unavailable');localStorage.setItem(key,value);}catch{throw Error('Unable to save courses in this browser.');}}
};
export function listCourses(){
 let stored=[];try{const parsed=JSON.parse(storage.get(CATALOG_KEY)||'[]');if(Array.isArray(parsed))stored=parsed;}catch{}
 return [DEFAULT_COURSE,...stored.filter(c=>c&&typeof c.id==='string'&&/^[A-Z0-9_-]{3,24}$/.test(c.id)&&typeof c.title==='string'&&Array.isArray(c.topics)&&c.topics.length>=2&&c.topics.length<=8&&c.id!==DEFAULT_COURSE.id)];
}
export function getCourse(id){return listCourses().find(c=>c.id===id)||DEFAULT_COURSE;}
function resolvedCourseId(){
 const fromUrl=typeof location!=='undefined'?new URLSearchParams(location.search).get('course'):null;
 const wanted=fromUrl||storage.get(ACTIVE_KEY)||DEFAULT_COURSE.id;
 return listCourses().some(c=>c.id===wanted)?wanted:DEFAULT_COURSE.id;
}
export const COURSE_ID=resolvedCourseId();
export function currentCourse(){return getCourse(COURSE_ID);}
export function addCourse({id,title,topics}){
 const code=String(id||'').trim().toUpperCase(),name=String(title||'').trim();
 const lessons=(Array.isArray(topics)?topics:String(topics||'').split(/\r?\n/)).map(x=>String(x).trim()).filter(Boolean);
 if(!/^[A-Z0-9_-]{3,24}$/.test(code))throw Error('Course code must use 3–24 letters, numbers, underscore or hyphen.');
 if(name.length<5||name.length>100)throw Error('Course title must be between 5 and 100 characters.');
 if(lessons.length<2||lessons.length>8||lessons.some(x=>x.length>110))throw Error('Provide 2–8 topics, one per line (up to 110 characters each).');
 if(listCourses().some(c=>c.id===code))throw Error('This course code already exists.');
 const next={id:code,title:name,school:'COURSE',topics:lessons};
 storage.set(CATALOG_KEY,JSON.stringify([...listCourses().slice(1),next]));
 return next;
}
export function courseUrl(id,{demo}={}){
 if(typeof location==='undefined')return './index.html';
 const path=location.pathname||'';
 const page=/\/studio\.html$/i.test(path)?'studio.html':/\/roulette\.html$/i.test(path)?'roulette.html':'index.html';
 const url=new URL(page,location.href);
 url.search='';
 if(demo??(new URLSearchParams(location.search).get('demo')==='1'))url.searchParams.set('demo','1');
 if(id!==DEFAULT_COURSE.id)url.searchParams.set('course',id);
 url.hash=page==='roulette.html'?(location.hash||''):(location.hash||'#home');
 return url.href;
}
export function switchCourse(id){
 if(!listCourses().some(c=>c.id===id))throw Error('Unknown course');
 storage.set(ACTIVE_KEY,id);
 if(typeof location!=='undefined')location.assign(courseUrl(id));
}