/* Projection messages are local to one course workspace and one demo/real mode. */
export function projectorMode(search=''){return new URLSearchParams(search).get('demo')==='1'?'demo':'real';}
export function projectorChannelName(courseId,mode){return `oral-exam-projector-sync-${courseId}-${mode}`;}
export function projectorStateKey(courseId,mode){return `oral-exam-projector-state-${courseId}-${mode}`;}
export function projectorScope(courseId,mode){return `${courseId}::${mode}`;}
export function scopeProjectorDTO(dto,{courseId,mode}){return dto?{...dto,projector_scope:projectorScope(courseId,mode)}:dto;}
export function isProjectorScope(dto,courseId,mode){return dto?.projector_scope===projectorScope(courseId,mode);}
export function projectorHref({courseId,mode,token=''}){
 if(typeof location==='undefined')return './projector.html';
 const url=new URL('./projector.html',location.href);
 if(courseId&&courseId!=='DEMO')url.searchParams.set('course',courseId);
 if(mode==='demo')url.searchParams.set('demo','1');
 url.hash=token;
 return url.href;
}
