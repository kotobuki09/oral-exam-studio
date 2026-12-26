/* Pure logic for the one-screen question roulette. No DOM, no database, no network.
 * The draw rule follows docs/SIMPLE_QUESTION_ROULETTE_PLAN.md: one press picks exactly
 * one question from the whole loaded bank; within a review cycle nothing repeats, and
 * when the cycle is exhausted a fresh shuffled cycle begins. */
import * as C from './core.js';

/** Everything a question needs to be shown and drawn: readable text and at least one
 *  lecture. Approval labels and quality checks are deliberately not filters — loading a
 *  question is the acceptance; only an explicitly retired (ARCHIVED) question is out.
 *  MCQ conversion stubs (conversion_required) carry no oral prompt of their own, so they
 *  are not drawn or listed until converted in the studio. */
export function usableQuestions(state){
 return (state?.questions||[]).filter(q=>q.review_status!=='ARCHIVED'
  &&!q.conversion_required
  &&Array.isArray(q.lecture_ids)&&q.lecture_ids.length>0
  &&C.normalize(questionText(q)).length>0);
}
/** The searchable/displayable text of a question, Vietnamese sources first. */
export function questionText(q){
 return [q.prompt_vi,q.task_vi,q.prompt_en,q.task_en,q.case_intro_vi,q.case_intro_en,q.title_vi,q.title_en,q.context_vi,q.context]
  .filter(v=>typeof v==='string'&&v.trim()).join(' ');
}
/** One representative line for excerpts: structured prompts already contain the task,
 *  so every field would just repeat it. Prefer the full prompt, then the task alone. */
export function displayText(q){
 for(const v of [q.prompt_vi,q.prompt_en,q.task_vi,q.task_en,q.title_vi,q.title_en])
  if(typeof v==='string'&&v.trim())return v;
 return '';
}
/** Fisher–Yates over a copy. rng(n) must return an integer in [0,n); the default is the
 *  crypto-backed C.randomIndex, tests may inject a deterministic one. */
export function shuffleBag(ids, rng){
 const bag=[...ids];
 for(let i=bag.length-1;i>0;i--){
  const j=(rng||(n=>C.randomIndex(n)))(i+1);
  [bag[i],bag[j]]=[bag[j],bag[i]];
 }
 return bag;
}
/** Newly imported ids join the running cycle at random positions. The queue keeps its
 *  order and each new id is spliced in at a random spot, so a fresh import never comes
 *  out as a deterministic file-order run at the tail of the cycle. */
export function mergeIntoBag(bag, addedIds, rng){
 const next=[...(bag||[])];
 for(const id of shuffleBag(addedIds||[], rng)){
  next.splice((rng||(n=>C.randomIndex(n)))(next.length+1),0,id);
 }
 return next;
}
/** Pick the next question id and return the bag to persist.
 *  Ids that meanwhile became unusable (archived, removed) are dropped silently; an
 *  empty or exhausted bag starts a fresh shuffled cycle over every usable id. */
export function pickNext(bag, usableIds, rng){
 const usable=new Set(usableIds);
 const unique=[...new Set(usableIds)];
 let rest=[...(bag||[])].filter(id=>usable.has(id));
 if(!rest.length)rest=shuffleBag(unique,rng);
 if(!rest.length)return {id:null,bag:[]};
 const [id,...tail]=rest;
 return {id,bag:tail};
}
/** Fold Vietnamese diacritics for matching: "khoa chinh" finds "Khoá chính". Used only
 *  to compare, never to change stored content. */
export function fold(s){
 return C.normalize(s).normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/đ/g,'d');
}
/** Client-side search across id, content and topic; accent-insensitive. Empty query
 *  returns everything. */
export function filterQuestions(questions, query){
 const q=fold(query);
 if(!q)return questions;
 return questions.filter(x=>fold(questionText(x)+' '+x.id+' '+(x.topic_vi||x.topic||'')+' '+(x.question_form||'')).includes(q));
}
/** One-line list excerpt of the question text. */
export function excerpt(q, max=120){
 const text=String(displayText(q)).replace(/\s+/g,' ').trim();
 return text.length>max?text.slice(0,max-1).trimEnd()+'…':text;
}
/** m:ss clock text for the answer timer (negative never shown; 0 = hết giờ). */
export function fmtClock(sec){
 const n=Math.max(0,Math.floor(sec));
 return Math.floor(n/60)+':'+String(n%60).padStart(2,'0');
}
/** Record a draw in the review history (newest first, capped, an id re-drawn after a
 *  reshuffle moves back to the head instead of appearing twice). */
export function pushHistory(history, id, at, max=8){
 const rest=(history||[]).filter(x=>x&&x.id!==id);
 return [{id,at},...rest].slice(0,max);
}
