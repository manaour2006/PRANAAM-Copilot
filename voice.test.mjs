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
 assert.equal((await post({...headers,origin:"https://elsewhere.invalid"},"bad")).status,403);
 assert.equal((await post({...headers,"Content-Type":"text/plain"},"bad")).status,415);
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
