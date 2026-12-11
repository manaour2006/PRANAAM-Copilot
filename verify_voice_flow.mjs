import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import assert from "node:assert/strict";
import {createServer} from "./host.mjs";
import {setTimeout as wait} from "node:timers/promises";

// Run with a provisioned model. Mock only browser hardware/DOM, use real HTTP and Whisper.
class Element extends EventTarget {
 constructor(tag){super();this.tag=tag;this.value="";this.children=[];this.classList=new Set();this.classList.remove=this.classList.delete;}
 setAttribute(k,v){this[k]=v;}
 append(...kids){this.children.push(...kids);}
 focus(){}
 querySelectorAll(){return [];}
 get childElementCount(){return this.children.length;}
}
const nodes=[];
globalThis.document={createElement(tag){const node=new Element(tag);nodes.push(node);return node;},querySelector(){return null;}};
globalThis.window=new EventTarget();
globalThis.location={protocol:"http:"};
let processor,stopped=false;
Object.defineProperty(globalThis,"navigator",{configurable:true,value:{mediaDevices:{getUserMedia:async()=>({getTracks:()=>[{stop(){stopped=true;}}]})}}});
const wav=fs.readFileSync(new URL("./voice-fixtures/fixture-0.wav",import.meta.url));
globalThis.AudioContext=class{sampleRate=wav.readUInt32LE(24);destination={};createScriptProcessor(){return processor={connect(){},disconnect(){}};}createMediaStreamSource(){return {connect(){}};}async resume(){} async close(){}};
const temp=fs.mkdtempSync(path.join(os.tmpdir(),"copilot-voice-"));
const dbPath=path.join(temp,"test.sqlite");
const server=createServer(dbPath);
const db=new DatabaseSync(dbPath,{readOnly:true});
const snapshot=()=>[db.prepare("SELECT * FROM sessions ORDER BY id").all(),db.prepare("SELECT * FROM audit ORDER BY seq").all()];
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const nativeFetch=globalThis.fetch;let cookie="",submitted=null,heard=null;
globalThis.fetch=async(path,opts={})=>{
 const res=await nativeFetch("http://127.0.0.1:"+server.address().port+path,{...opts,headers:{...opts.headers,cookie}});
 cookie=res.headers.get("set-cookie")?.split(";")[0]||cookie;
 if(path.endsWith("/message"))submitted=JSON.parse(opts.body).message;
 if(path.endsWith("/transcribe"))heard=await res.clone().json();
 return res;
};
try{
 const {mountCopilot}=await import("./static/widget.js");
 const ready=Promise.withResolvers();mountCopilot(new Element("div"),{onState:ready.resolve});await ready.promise;
 const mic=nodes.find(n=>n.textContent==="Mic"),input=nodes.find(n=>n["aria-label"]==="Message");
 const other=await nativeFetch("http://127.0.0.1:"+server.address().port+"/api/copilot/state");
 const otherCookie=other.headers.get("set-cookie").split(";")[0];
 assert.notEqual(otherCookie,cookie);
 const before=snapshot();
 mic.onclick();await wait(5);
 const samples=Float32Array.from(new Int16Array(wav.buffer,wav.byteOffset+44,(wav.length-44)/2),n=>n/32768);
 for(let i=0;i<samples.length;i+=2048)processor.onaudioprocess({inputBuffer:{getChannelData:()=>samples.subarray(i,i+2048)}});
 const uploading=new Promise(ok=>server.once("request",ok));
 mic.onclick();
 await uploading;
 const second=await nativeFetch("http://127.0.0.1:"+server.address().port+"/api/copilot/voice/transcribe",{method:"POST",headers:{cookie:otherCookie,"content-type":"audio/wav"},body:wav});
 assert.equal(second.status,429);
 const deadline=Date.now()+130000;
 while(!heard && Date.now()<deadline)await wait(50);
 assert.ok(heard?.success,JSON.stringify(heard));
 await wait(100);
 assert.deepEqual(snapshot()[0].map(row=>JSON.parse(row.record).profile),before[0].map(row=>JSON.parse(row.record).profile));
 assert.equal(heard.language,"en");assert.ok(heard.processingTimeMs>0);
 assert.equal(submitted,heard.text);assert.ok(stopped);
 assert.ok(nodes.some(n=>n.textContent==="Save change"));
 console.log("Whisper automatically submitted the command for confirmation.",JSON.stringify(heard));
}finally{await new Promise(r=>server.close(r));db.close();fs.rmSync(temp,{recursive:true});}
