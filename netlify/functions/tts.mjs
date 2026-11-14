/**
 * Dual-provider TTS proxy: ElevenLabs primary, Mistral backup.
 * Credentials stay in Netlify Functions scope. Voice IDs are public identifiers,
 * not secrets, so sensible defaults are baked in and overridable via env.
 * Every request must present the shared secret in `x-app-token` (env APP_TTS_TOKEN);
 * the check runs before any provider is called, so an unauthenticated caller can
 * never spend provider credits. The Origin check stays as defence-in-depth, and the
 * provider spending cap is still mandatory before enabling a paid key.
 */
const bad=(status,error)=>Response.json({error},{status,headers:{'cache-control':'no-store'}});
const env=name=>globalThis.Netlify?.env?.get?.(name)||process.env[name];
const VOICE_ID=/^[a-zA-Z0-9_-]+$/;
// Luat Ha (northern, educational) for Vietnamese; Alice (clear educator) for English.
const ELEVEN_VI='XxwGhIjVPkwYIwypAcLL',ELEVEN_EN='Xb7hH8MSUJpSbSDYk0k2';
const audio=bytes=>new Response(bytes,{status:200,headers:{'content-type':'audio/mpeg','cache-control':'no-store','x-content-type-options':'nosniff'}});
/** Constant-time string compare so a wrong token leaks no timing signal. */
function sameSecret(a,b){
 const x=new TextEncoder().encode(String(a)),y=new TextEncoder().encode(String(b));
 let diff=x.length^y.length;
 for(let i=0;i<Math.max(x.length,y.length);i++)diff|=(x[i]??0)^(y[i]??0);
 return diff===0;
}
/** The token gate. Missing configuration and a wrong token are both hard stops. */
function authorized(request){
 const expected=env('APP_TTS_TOKEN');
 if(typeof expected!=='string'||expected.length<16)return {ok:false,status:503,error:'tts_not_configured'};
 const presented=request.headers.get('x-app-token');
 if(typeof presented!=='string'||!presented)return {ok:false,status:401,error:'unauthorized'};
 if(!sameSecret(presented,expected))return {ok:false,status:401,error:'unauthorized'};
 return {ok:true};
}

async function elevenlabs(input,lang){
 const key=env('ELEVENLABS_API_KEY');
 if(!key)return null;
 const voice=lang==='vi'?(env('ELEVENLABS_VOICE_ID_VI')||ELEVEN_VI):(env('ELEVENLABS_VOICE_ID_EN')||env('ELEVENLABS_VOICE_ID')||ELEVEN_EN);
 if(!VOICE_ID.test(voice))return null;
 const body=lang==='vi'
  ?{text:input,model_id:'eleven_turbo_v2_5',language_code:'vi',voice_settings:{stability:.45,similarity_boost:.8,style:.3,speed:1,use_speaker_boost:true}}
  :{text:input,model_id:'eleven_multilingual_v2',voice_settings:{stability:.45,similarity_boost:.8,style:.35,speed:1,use_speaker_boost:true}};
 const response=await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_128`,{
  method:'POST',signal:AbortSignal.timeout(20000),
  headers:{'xi-api-key':key,'content-type':'application/json',accept:'audio/mpeg'},
  body:JSON.stringify(body)
 });
 if(!response.ok||!response.headers.get('content-type')?.startsWith('audio/'))return null;
 const bytes=Buffer.from(await response.arrayBuffer());
 return bytes.length>0&&bytes.length<=4500000?bytes:null;
}

async function mistral(input){
 const key=env('MISTRAL_API_KEY');
 if(!key)return null;
 const voice=env('MISTRAL_VOICE_ID')||'gb_jane_neutral';
 if(!VOICE_ID.test(voice))return null;
 const response=await fetch('https://api.mistral.ai/v1/audio/speech',{
  method:'POST',signal:AbortSignal.timeout(20000),
  headers:{Authorization:`Bearer ${key}`,'content-type':'application/json'},
  body:JSON.stringify({model:'voxtral-mini-tts-3-0',voice_id:voice,response_format:'mp3',input})
 });
 if(!response.ok)return null;
 const payload=await response.json();
 if(typeof payload.audio_data!=='string'||!payload.audio_data)return null;
 const bytes=Buffer.from(payload.audio_data,'base64');
 return bytes.length>0&&bytes.length<=4500000?bytes:null;
}

export default async function handler(request){
 if(request.method!=='POST')return bad(405,'method_not_allowed');
 const origin=request.headers.get('origin');
 if(origin&&origin!==new URL(request.url).origin)return bad(403,'origin_not_allowed');
 // Authenticate before parsing the body or touching a provider: an unauthenticated
 // caller must not be able to reach the paid APIs, whatever the payload says.
 const gate=authorized(request);
 if(!gate.ok)return bad(gate.status,gate.error);
 if(!request.headers.get('content-type')?.includes('application/json'))return bad(415,'json_required');
 let body;
 try{body=await request.json();}catch{return bad(400,'invalid_json');}
 const input=typeof body?.input==='string'?body.input.trim():'';
 if(input.length<2||input.length>1300)return bad(400,'input_out_of_range');
 const lang=body?.lang==='vi'?'vi':'en';
 if(body?.lang!==undefined&&!['en','vi'].includes(body.lang))return bad(400,'invalid_language');
 const configured=env('ELEVENLABS_API_KEY')||env('MISTRAL_API_KEY');
 if(!configured)return bad(503,'tts_not_configured');
 for(const [provider,run] of [['elevenlabs',()=>elevenlabs(input,lang)],['mistral',()=>mistral(input)]]){
  try{
   const bytes=await run();
   if(bytes){const response=audio(bytes);response.headers.set('x-tts-provider',provider);return response;}
  }catch{/* try next provider */}
 }
 return bad(502,'tts_upstream_unavailable');
}
export const config={path:'/.netlify/functions/tts',rateLimit:{action:'rate_limit',aggregateBy:['ip','domain'],windowSize:60,windowLimit:6}};