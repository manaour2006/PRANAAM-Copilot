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
const server=createServer(":memory:");await new Promise(r=>server.listen(0,"127.0.0.1",r));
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
 mic.onclick();await wait(5);
 const samples=Float32Array.from(new Int16Array(wav.buffer,wav.byteOffset+44,(wav.length-44)/2),n=>n/32768);
 for(let i=0;i<samples.length;i+=2048)processor.onaudioprocess({inputBuffer:{getChannelData:()=>samples.subarray(i,i+2048)}});
 mic.onclick();
 const deadline=Date.now()+130000;
 while(!heard && Date.now()<deadline)await wait(50);
 assert.ok(heard?.success,JSON.stringify(heard));
 await wait(100);
 assert.ok(input.value);assert.equal(input.value,heard.text);assert.equal(submitted,null);assert.ok(stopped);
 input.value="show my passport";nodes.find(n=>n.tag==="form").onsubmit({preventDefault(){}});
 await wait(500);assert.equal(submitted,"show my passport");
 console.log("Real synthetic recording → Whisper → editable input → manual send passed.",JSON.stringify(heard));
}finally{await new Promise(r=>server.close(r));}
