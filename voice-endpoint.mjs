import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

export function voiceEndpoint(db) {
  let child, pending, busy=false;
  const recent=new Map();
  function stop() { child?.kill(); child=null; }
  function infer(bytes, language) {
    if(!child){
      const proc=spawn(process.env.WHISPER_PYTHON || "python",["-u",fileURLToPath(new URL("./whisper_worker.py",import.meta.url))],{stdio:["pipe","pipe","inherit"],windowsHide:true});
      child=proc;
      const failed=()=>{if(child===proc){child=null;pending?.({success:false,error:"Speech worker unavailable.",status:503});}};
      proc.once("error",failed);proc.once("exit",failed);proc.stdin.on("error",failed);
      createInterface({input:proc.stdout}).on("line",line=>{
        if(child!==proc)return;
        try{pending?.(JSON.parse(line));}catch{failed();proc.kill();}
      });
    }
    return new Promise(resolve=>{
      const timer=setTimeout(()=>{stop();pending?.({success:false,error:"Transcription timed out.",status:504});},120000);
      pending=result=>{clearTimeout(timer);pending=null;resolve(result);};
      child.stdin.write(JSON.stringify({audio:bytes.toString("base64"),language})+"\n");
    });
  }
  async function handle(req,res,send){
    const fail=(code,error)=>send(code,{success:false,error});
    if(req.method!=="POST")return fail(405,"POST required.");
    const id=/(?:^|;\s*)cb_demo=([\da-f-]{36})(?:;|$)/.exec(req.headers.cookie||"")?.[1];
    if(!id || !db.prepare("SELECT 1 FROM sessions WHERE id=?").get(id))return fail(401,"Open your passport session first.");
    if(req.headers.origin && req.headers.origin!==`http://${req.headers.host}` && req.headers.origin!==`https://${req.headers.host}`)return fail(403,"Origin denied.");
    if(req.headers["content-type"]!=="audio/wav")return fail(415,"PCM WAV required.");
    const language=req.headers["x-speech-language"]||process.env.WHISPER_LANGUAGE||"auto";
    if(!["en","hi","auto"].includes(language))return fail(400,"Unsupported language.");
    const now=Date.now();
    for(const [key,item] of recent)if(now-item.start>=60000)recent.delete(key);
    const bucket=recent.get(id)||{start:now,count:0};
    if(bucket.count>=8)return fail(429,"Voice request limit reached.");
    if(busy)return fail(429,"Speech service busy. Try again shortly.");
    bucket.count++;recent.set(id,bucket);
    const limit=96000*2*90+4096;
    if(Number(req.headers["content-length"])>limit)return fail(413,"Recording too large.");
    busy=true;
    const deadline=setTimeout(()=>{
      res.setHeader("Connection","close");
      res.once("finish",()=>req.destroy());
      fail(408,"Audio upload timed out.");
    },30000);
    try{
      let size=0;const chunks=[];
      for await(const chunk of req){size+=chunk.length;if(size>limit)return fail(413,"Recording too large.");chunks.push(chunk);}
      clearTimeout(deadline);
      const bytes=Buffer.concat(chunks);
      if(bytes.toString("ascii",0,4)!=="RIFF" || bytes.toString("ascii",8,12)!=="WAVE")return fail(422,"Invalid WAV recording.");
      if(res.destroyed)return;
      const cancelInference=()=>{
        const resolve=pending;
        stop();
        resolve?.({success:false,status:499,error:"Transcription canceled."});
      };
      res.once("close",cancelInference);
      try{
        const result=await infer(bytes,language);
        if(!res.destroyed)send(result.success?200:result.status||503,result);
      }finally{res.off("close",cancelInference);}
    }catch{if(!res.destroyed && !res.headersSent)fail(400,"Audio transfer interrupted.");}
    finally{clearTimeout(deadline);busy=false;}
  }
  return {handle,close:stop};
}
