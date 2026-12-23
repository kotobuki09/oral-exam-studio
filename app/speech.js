/** Text to speech for the currently visible question only; never reads rubrics.
 *  Speech is synthesized by the browser itself (Web Speech API). No shared secret is
 *  read in the page and no paid TTS endpoint is called from the browser: the paid proxy
 *  stays server-side only, so a client can never extract or replay its credential. */
/** Kept for API compatibility: the browser never holds a proxy token. */
export function ttsToken(){return '';}
export function stopSpeech(){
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
 return browserVoice(input,lang); // browser voice is the only speech path
}
