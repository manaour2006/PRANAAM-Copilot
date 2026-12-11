import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "./host.mjs";
import {pcmWave} from "./static/whisper.mjs";
import {createOfflineRecognizer} from "./static/speech.mjs";
test("upload requires existing session, allowed origin, language and valid WAV",async()=>{
 const server=createServer(":memory:");await new Promise(ok=>server.listen(0,"127.0.0.1",ok));
 try{
 const base="http://127.0.0.1:"+server.address().port;
 const post=(headers,body)=>fetch(base+"/api/copilot/voice/transcribe",{method:"POST",headers,body});
 assert.equal((await post({"Content-Type":"audio/wav"},"bad")).status,401);
 const cookie=(await fetch(base+"/api/copilot/state")).headers.get("set-cookie").split(";")[0];
 const headers={cookie,"Content-Type":"audio/wav"};
 assert.equal((await post({...headers,cookie:"other-"+cookie},"bad")).status,401);
 assert.equal((await post({...headers,origin:"https://elsewhere.invalid"},"bad")).status,403);
 assert.equal((await post({...headers,"Content-Type":"text/plain"},"bad")).status,415);
 assert.equal((await post({...headers,"x-speech-language":"unsupported"},"bad")).status,400);
 assert.equal((await post(headers,"bogus")).status,422);
 assert.equal((await post(headers,pcmWave(new Float32Array(16000),16000))).status,422);
 }finally{await new Promise(ok=>server.close(ok));}
});
test("permission errors, empty and silent capture, disconnect, cancellation cleanup",async()=>{
 globalThis.window=new EventTarget();
 let processor,track,stops=0;
 globalThis.AudioContext=class{sampleRate=16000;destination={};createScriptProcessor(){return processor={connect(){},disconnect(){}};}createMediaStreamSource(){return {connect(){}};}async resume(){} async close(){}};
 for(const kind of ["denied","missing","empty","silence","disconnected","abort"]){
   Object.defineProperty(globalThis,"navigator",{configurable:true,value:{mediaDevices:{getUserMedia:async()=>{
    if(kind==="missing"||kind==="denied")throw Error(kind);
    track={stop:()=>stops++};return {getTracks:()=>[track],getAudioTracks:()=>[track]};
   }}}});
   let ended=0,error="";
   const mic=createOfflineRecognizer("",()=>assert.fail("invalid recordings must not be uploaded"));
   mic.onend=()=>ended++;mic.onerror=e=>error=e.error;
   await mic.start();
   if(kind==="silence")processor.onaudioprocess({inputBuffer:{getChannelData:()=>new Float32Array(2048)}});
   if(kind==="disconnected")track.onended();else if(kind==="abort")mic.abort();else await mic.stop();
   assert.equal(ended,1);if(kind!=="abort")assert.ok(error);
 }
 assert.equal(stops,4);
});

test("incomplete upload holds one inference slot and limits apply per session", async () => {
 const server=createServer(":memory:");
 await new Promise(ok=>server.listen(0,"127.0.0.1",ok));
 const base="http://127.0.0.1:"+server.address().port;
 const endpoint=base+"/api/copilot/voice/transcribe";
 const session=async()=>(await fetch(base+"/api/copilot/state")).headers.get("set-cookie").split(";")[0];
 const cookie=await session(),other=await session();
 const post=(cookie,body)=>fetch(endpoint,{method:"POST",headers:{cookie,"content-type":"audio/wav"},body});
 const {request}=await import("node:http");
 let upload;
 try {
   const received=new Promise(ok=>server.once("request",ok));
   const done=new Promise((ok,fail)=>{
     upload=request(endpoint,{method:"POST",headers:{cookie,"content-type":"audio/wav"}},res=>{res.resume();ok(res.statusCode);});
     upload.on("error",fail);upload.write("RIFF");
   });
   await received;
   assert.equal((await post(other,"bad")).status,429);
   upload.end();
   assert.equal(await done,422);
   assert.equal((await post(other,new Uint8Array(96000*2*90+4097))).status,413);
   for(let i=1;i<8;i++)assert.equal((await post(cookie,"bad")).status,422);
   assert.equal((await post(cookie,"bad")).status,429);
   assert.equal((await post(other,"bad")).status,422);
 } finally {upload?.destroy();await new Promise(ok=>server.close(ok));}
});

test("late permission and page exit release capture and discard pending transcripts",async()=>{
 globalThis.window=new EventTarget();
 let stops=0,closed=0,processor;
 const permission=Promise.withResolvers();
 const track={stop(){stops++;}};
 const stream={getTracks:()=>[track],getAudioTracks:()=>[track]};
 Object.defineProperty(globalThis,"navigator",{configurable:true,value:{mediaDevices:{getUserMedia:()=>permission.promise}}});
 const waiting=createOfflineRecognizer();
 const started=waiting.start();
 waiting.abort();permission.resolve(stream);
 await started;assert.equal(stops,1);
 globalThis.AudioContext=class {
   sampleRate=16000;destination={};
   createScriptProcessor(){return processor={connect(){},disconnect(){}};}
   createMediaStreamSource(){return {connect(){}};}
   async resume(){} async close(){closed++;}
 };
 const upload=Promise.withResolvers();
 let signal,ended=0,results=0;
 const mic=createOfflineRecognizer("",(audio,rate,abortSignal)=>{signal=abortSignal;return upload.promise;});
 mic.onend=()=>ended++;mic.onresult=()=>results++;
 await mic.start();
 processor.onaudioprocess({inputBuffer:{getChannelData:()=>new Float32Array(8192).fill(.1)}});
 const stopping=mic.stop();
 window.dispatchEvent(new Event("pagehide"));
 assert.ok(signal.aborted);
 upload.resolve("stale draft");await stopping;
 assert.deepEqual([stops,closed,ended,results],[2,1,1,0]);
});
