/**
 * Course registry. Local course metadata is not uploaded; each course is given
 * a separate IndexedDB workspace. HSB3102E keeps its original database name.
 */
const CATALOG_KEY = 'oral-studio-course-catalog-v11';
const ACTIVE_KEY = 'oral-studio-active-course-v11';
export const DEMO_TOPICS = Object.freeze([
 'Course orientation','Core concepts','Asking good questions','Evidence and examples',
 'Working with data','Common mistakes','Review and reflection','Synthesis and next steps'
]);
export const DEFAULT_COURSE = Object.freeze({
 id:'DEMO', title:'Oral Exam Studio — Starter Course', school:'DEMO',
 topics:[...DEMO_TOPICS]
});
export function courseTopicsForMode(course,mode='real'){
 if(course?.id===DEFAULT_COURSE.id&&mode!=='demo')return ['Tất cả câu hỏi'];
 return Array.isArray(course?.topics)&&course.topics.length?course.topics:['Tất cả câu hỏi'];
}
export function courseDisplayLabel(course,mode='real'){
 if(course?.id===DEFAULT_COURSE.id&&mode!=='demo'){
  return {label:'Mặc định',title:'Không gian thi chính thức',option:'Mặc định · Chính thức'};
 }
 if(course?.id===DEFAULT_COURSE.id&&mode==='demo'){
  return {label:'DEMO',title:'Dữ liệu mẫu (Demo)',option:'DEMO · Dữ liệu mẫu'};
 }
 return {label:course.id,title:course.title,option:`${course.id} · ${course.title}`};
}
const storage={
 get(key){try{return typeof localStorage==='undefined'?null:localStorage.getItem(key);}catch{return null;}},
 set(key,value){try{if(typeof localStorage==='undefined')throw Error('Storage unavailable');localStorage.setItem(key,value);}catch{throw Error('Unable to save courses in this browser.');}}
};
export function slugCourseCode(title){
 const folded=String(title||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/gi,'d').toUpperCase();
 const base=folded.replace(/[^A-Z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,20);
 if(base.length>=3)return base;
 return (base||'CRS')+'-'+String(Math.floor(100+Math.random()*900));
}
export function parseCourseTopics(input){
 if(Array.isArray(input)){
  const list=input.map(x=>String(x||'').trim()).filter(Boolean);
  return list.length?list:['Tất cả câu hỏi'];
 }
 const raw=String(input??'').trim();
 if(!raw)return ['Tất cả câu hỏi'];
 if(/^\d{1,2}$/.test(raw)){
  const n=Math.max(1,Math.min(24,Number(raw)));
  return Array.from({length:n},(_,i)=>`Bài ${String(i+1).padStart(2,'0')}`);
 }
 const list=raw.split(/[\r\n;]+/).map(x=>x.trim()).filter(Boolean);
 return list.length?list:['Tất cả câu hỏi'];
}
export function listCourses(){
 let stored=[];try{const parsed=JSON.parse(storage.get(CATALOG_KEY)||'[]');if(Array.isArray(parsed))stored=parsed;}catch{}
 return [DEFAULT_COURSE,...stored.filter(c=>c&&typeof c.id==='string'&&/^[A-Z0-9_-]{2,24}$/.test(c.id)&&typeof c.title==='string'&&Array.isArray(c.topics)&&c.topics.length>=1&&c.topics.length<=24&&c.id!==DEFAULT_COURSE.id)];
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
 const name=String(title||'').trim();
 if(name.length<2||name.length>100)throw Error('Tên học phần cần từ 2 đến 100 ký tự.');
 let code=String(id||'').trim().toUpperCase().replace(/\s+/g,'-').replace(/[^A-Z0-9_-]/g,'');
 if(!code)code=slugCourseCode(name);
 if(code.length<2)code=slugCourseCode(name);
 code=code.slice(0,24);
 const existing=new Set(listCourses().map(c=>c.id));
 if(existing.has(code)){
  if(String(id||'').trim())throw Error('Mã học phần này đã tồn tại.');
  let n=2;while(existing.has(`${code.slice(0,20)}-${n}`))n++;
  code=`${code.slice(0,20)}-${n}`;
 }
 const lessons=parseCourseTopics(topics);
 if(lessons.length<1||lessons.length>24||lessons.some(x=>x.length>110))throw Error('Nhập từ 1 đến 24 chủ đề (tối đa 110 ký tự mỗi dòng), hoặc để trống để dùng chung 1 nhóm.');
 const next={id:code,title:name,school:'COURSE',topics:lessons};
 storage.set(CATALOG_KEY,JSON.stringify([...listCourses().slice(1),next]));
 return next;
}
export function courseUrl(id,{demo,page}={}){
 if(typeof location==='undefined')return './index.html';
 const path=location.pathname||'';
 if(page&&!['index.html','studio.html','roulette.html'].includes(page))throw new Error('Unknown course page');
 page??=/\/studio\.html$/i.test(path)?'studio.html':/\/roulette\.html$/i.test(path)?'roulette.html':'index.html';
 const url=new URL(page,location.href);
 url.search='';
 if(demo??(new URLSearchParams(location.search).get('demo')==='1'))url.searchParams.set('demo','1');
 if(id!==DEFAULT_COURSE.id)url.searchParams.set('course',id);
 const currentPage=/\/studio\.html$/i.test(path)?'studio.html':/\/roulette\.html$/i.test(path)?'roulette.html':'index.html';
 url.hash=page===currentPage?(location.hash||(page==='roulette.html'?'':'#home')):'';
 return url.href;
}
export function switchCourse(id){
 if(!listCourses().some(c=>c.id===id))throw Error('Unknown course');
 storage.set(ACTIVE_KEY,id);
 if(typeof location!=='undefined')location.assign(courseUrl(id));
}
