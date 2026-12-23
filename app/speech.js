/** Text to speech for the currently visible question only; never reads rubrics.
 *  The proxy requires a shared secret in `x-app-token`. The secret is never hardcoded
 *  here: it is read at runtime from <meta name="tts-token" content="..."> or
 *  window.__TTS_TOKEN__. When neither is present the proxy is not called at all and the
 *  browser's own speech synthesis is used, so a deployment without a token stays silent
 *  on the network instead of leaking a credential into the bundle. */
let active=null,objectUrl=null,controller=null;
/** The configured proxy token, or '' when this build has none (browser voice only). */
export function ttsToken(){
 if(typeof window!=='undefined'&&typeof window.__TTS_TOKEN__==='string')return window.__TTS_TOKEN__.trim();
 if(typeof document!=='undefined')return (document.querySelector('meta[name="tts-token"]')?.content||'').trim();
 return '';
}
export function stopSpeech(){
 if(controller){controller.abort();controller=null;}
 if(active){active.pause();active.src='';active=null;}
 if(objectUrl){URL.revokeObjectURL(objectUrl);objectUrl=null;}
 if(typeof window!=='undefined')window.speechSynthesis?.cancel();
}
function pickBrowserVoice(lang){
 try{
  const target=lang==='vi'?'vi':'en';
  const voices=window.speechSynthesis?.getVoices?.()||[];
  return voices.find(v=>String(v.lang||'').toLowerCase().startsWith(target))||null;
 }catch{return null;}
}
function browserVoice(text,lang){
 if(!('speechSynthesis' in window)||!('SpeechSynthesisUtterance' in window))throw Error('Trình duyệt này không hỗ trợ đọc giọng nói.');
 const utterance=new SpeechSynthesisUtterance(text);
 utterance.lang=lang==='vi'?'vi-VN':'en-US';utterance.rate=.95;utterance.pitch=1;
 const voice=pickBrowserVoice(lang);
 if(voice)utterance.voice=voice;
 try{window.speechSynthesis.cancel();if(window.speechSynthesis.paused)window.speechSynthesis.resume();window.speechSynthesis.speak(utterance);}
 catch{throw Error('Không thể phát giọng đọc lúc này.');}
 return 'browser';
}
export async function speakQuestion(text,lang='en'){
 const input=String(text||'').trim().slice(0,1300);
 if(!input)throw Error('There is no visible question to read.');
 stopSpeech();
 const token=ttsToken();
 if(!token)return browserVoice(input,lang); // no secret configured: never hit the proxy
 controller=new AbortController();const current=controller;
 try{
  const response=await fetch('/.netlify/functions/tts',{
   method:'POST',headers:{'content-type':'application/json','x-app-token':token},
   body:JSON.stringify({input,lang}),signal:controller.signal
  });
  if(!response.ok)throw Error('TTS unavailable');
  const provider=response.headers.get('x-tts-provider')||'elevenlabs';
  const blob=await response.blob();
  if(current!==controller)return 'cancelled';
  objectUrl=URL.createObjectURL(blob);
  active=new Audio(objectUrl);
  active.onended=()=>{if(active){active.pause();active=null;}if(objectUrl){URL.revokeObjectURL(objectUrl);objectUrl=null;}};
  await active.play();controller=null;
  return provider;
 }catch(error){
  if(current!==controller||error.name==='AbortError')return 'cancelled';
  stopSpeech();
  return browserVoice(input,lang);
 }
}
