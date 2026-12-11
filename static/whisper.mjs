export function pcmWave(samples,rate) {
  const buffer=new ArrayBuffer(44+2*samples.length), view=new DataView(buffer);
  const tag=(offset,text)=>[...text].forEach((c,i)=>view.setUint8(offset+i,c.charCodeAt(0)));
  tag(0,"RIFF");view.setUint32(4,36+2*samples.length,true);tag(8,"WAVE");tag(12,"fmt ");
  view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);
  view.setUint32(24,rate,true);view.setUint32(28,rate*2,true);view.setUint16(32,2,true);view.setUint16(34,16,true);
  tag(36,"data");view.setUint32(40,samples.length*2,true);
  samples.forEach((x,i)=>view.setInt16(44+i*2,Math.round(Math.min(1,Math.max(-1,x))*32767),true));
  return buffer;
}
export async function transcribeSpeech(samples,rate,signal,language="auto"){
  let response;
  try {response=await fetch("/api/copilot/voice/transcribe",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"audio/wav",...(language==="auto"?{}:{"X-Speech-Language":language})},body:pcmWave(samples,rate),signal});}
  catch(error){if(signal.aborted)throw error;throw Error("Connection interrupted. Check the local server and record again.");}
  if(!response.headers.get("content-type")?.includes("application/json"))throw Error("The speech server returned an invalid response.");
  const result=await response.json();
  if(!response.ok || !result.success || !result.text?.trim())throw Error(result.error||"Transcription unavailable.");
  return result.text;
}
