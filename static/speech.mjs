import { speechModel } from "./speech-model.mjs";

export function speechFeatures(samples, sampleRate) {
  const {rate,bands}=speechModel;
  const width=160, ratio=sampleRate/rate;
  const pcm=[];
  for(let i=0;i<Math.floor(samples.length/ratio);i++){
    const a=Math.floor(i*ratio),b=Math.max(a+1,Math.floor((i+1)*ratio));
    let sum=0;for(let j=a;j<b;j++)sum+=samples[j];
    pcm.push(sum/(b-a));
  }
  const frames=[];
  let max=0;
  for(let i=0;i+width<=pcm.length;i+=width){
    const f=pcm.slice(i,i+width);
    const energy=f.reduce((s,x)=>s+x*x,0)/width;
    max=Math.max(max,energy);frames.push({f,energy});
  }
  const cutoff=Math.max(.000035,max*.022);
  const first=frames.findIndex(x=>x.energy>cutoff);
  const last=frames.findLastIndex(x=>x.energy>cutoff);
  if(first<0||last-first<4)return null;
  const result=[];
  for(let t=0;t<24;t++){
    const f=frames[first+Math.round(t*(last-first)/23)].f;
    const row=bands.map(freq=>{
      let r=0,q=0;
      for(let i=0;i<width;i++){
        const y=f[i]*(.5-.5*Math.cos(2*Math.PI*i/(width-1)));
        const angle=2*Math.PI*i*freq/rate;
        r+=y*Math.cos(angle);q+=y*Math.sin(angle);
      }
      return Math.log1p(r*r+q*q);
    });
    const avg=row.reduce((s,x)=>s+x,0)/row.length;
    result.push(...row.map(x=>x-avg));
  }
  const norm=Math.hypot(...result);
  return norm>0?result.map(x=>x/norm):null;
}

export function recognizeCommand(vector, enrollment={}) {
  if(!vector)return null;
  const ranked=speechModel.commands.map((command,i)=>{
    const templates=enrollment[command]?.length?enrollment[command]:[speechModel.prototypes[i]];
    const score=Math.max(...templates.map(row=>row.reduce((total,x,j)=>total+x*vector[j],0)));
    return {command,score};
  }).sort((a,b)=>b.score-a.score);
  const best=ranked[0];
  return best.score>=speechModel.threshold && best.score-ranked[1].score>=speechModel.margin?best.command:null;
}

const storageKey="cb-offline-speech-v1";
function loadEnrollment(){
  try{return JSON.parse(localStorage.getItem(storageKey))||{};}catch{return {};}
}
export const voiceCommands=speechModel.commands;

export function createOfflineRecognizer(enrollCommand="", transcribe=null, options={}){
  let processing=false;
  const controller=new AbortController();
  let active=false,stream,context,processor,timeout;
  let chunks=[],size=0,rate=0,peak=0,voicedSeconds=0,lastVoice=0;
  const release=()=>{
    clearTimeout(timeout);
    if (processor) { processor.onaudioprocess=null; processor.disconnect(); }
    stream?.getTracks().forEach(track=>{ track.onended=null; track.onmute=null; track.stop(); });
    context?.close().catch(()=>{});context=null;stream=null;processor=null;
  };
  const finish=()=>{
    release();active=false;processing=false;chunks=[];window.removeEventListener("pagehide",api.abort);
    api.onend?.();
  };
  const api={
    async start(){
      if(active||processing)return;
      active=true;window.addEventListener("pagehide",api.abort);
      timeout=setTimeout(()=>{if(active){api.onerror?.({error:"Microphone access timed out."});api.abort();}},30000);
      try{
        if(!navigator.mediaDevices?.getUserMedia)throw Error("Microphone access is unavailable in this page. Try the localhost edition.");
        stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,...(options.deviceId?{deviceId:{exact:options.deviceId}}:{})},video:false});
        if(!active){stream.getTracks().forEach(track=>track.stop());return;}
        const track=stream.getAudioTracks?.()[0];
        const interrupted=()=>{if(active){api.onerror?.({error:"Microphone muted or disconnected."});api.abort();}};
        if(track?.muted || track?.readyState==="ended"){ interrupted(); return; }
        if(track){track.onended=interrupted;track.onmute=interrupted;}
        context=new AudioContext();
        rate=context.sampleRate;
        processor=context.createScriptProcessor(2048,1,1);
        processor.onaudioprocess=event=>{
          if(!active)return;
          const part=Float32Array.from(event.inputBuffer.getChannelData(0));
          chunks.push(part);size+=part.length;
          const level=Math.sqrt(part.reduce((sum,x)=>sum+x*x,0)/part.length);
          peak=Math.max(peak,level);
          const elapsed=size/rate;
          api.onlevel?.({level,seconds:elapsed});
          if(transcribe){
            // Combine energy with waveform crossings to ignore DC and high-frequency hiss.
            let crossings=0;
            for(let i=1;i<part.length;i++)if((part[i]>0)!==(part[i-1]>0))crossings++;
            const hz=crossings*rate/(2*part.length);
            if(level>.007 && hz>65 && hz<3500){lastVoice=elapsed;voicedSeconds+=part.length/rate;}
            const pause=Math.max(3,options.pauseSeconds||5);
            if(voicedSeconds>.4 && elapsed-lastVoice>=pause)api.stop();
          }
        };
        context.createMediaStreamSource(stream).connect(processor);
        processor.connect(context.destination);
        await context.resume();
        if(active){clearTimeout(timeout);api.onstart?.();timeout=setTimeout(()=>api.stop(),transcribe ? Math.min(90,Math.max(1,options.maxSeconds||60))*1000 : 6500);}
      }catch(error){if(active){api.onerror?.({error:error.message});finish();}}
    },
    async stop(){
      if(!active||processing)return;
      processing=true;release();
      try{
        if(!rate||!size)throw Error("No audio arrived from the microphone. Check this page's microphone permission and the selected Windows input device.");
        if(peak<.006)throw Error("Audio arrived, but the microphone signal was too quiet. Check mute and input volume.");

        const data=new Float32Array(size);
        let offset=0;
        for(const chunk of chunks){data.set(chunk,offset);offset+=chunk.length;}
        if(transcribe){
          api.onprocessing?.();
          const text=await transcribe(data,rate,controller.signal,options.language||"auto");
          if(!controller.signal.aborted)api.onresult?.({results:[[{transcript:text}]]});
          return;
        }
        const vector=speechFeatures(data,rate);
        if(enrollCommand && speechModel.commands.includes(enrollCommand) && vector){
          const enrolled=loadEnrollment();
          enrolled[enrollCommand]=[...(enrolled[enrollCommand]||[]),vector].slice(-5);
          localStorage.setItem(storageKey,JSON.stringify(enrolled));
          api.onenrolled?.();
        }else{
          const command=recognizeCommand(vector,loadEnrollment());
          if(!command)throw Error("Audio captured. No command matched. Try a listed phrase or record an example of your voice.");
          api.onresult?.({results:[[{transcript:command}]]});
        }
      }catch(error){if(!controller.signal.aborted)api.onerror?.({error:error.message});}
      finally{if(active)finish();}
    },
    abort(){controller.abort();if(active)finish();},
  };
  return api;
}
