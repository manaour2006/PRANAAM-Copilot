import test from "node:test";import fs from "node:fs";import vm from "node:vm";import assert from "node:assert/strict";import {webcrypto} from "node:crypto";
test("shipped standalone engine: no fetch dependency, safe preview, step-up, persistence and model-only clarification",()=>{
 const html=fs.readFileSync(new URL("./CredBridge-Offline.html",import.meta.url),"utf8");
 const script=html.split("<script>")[1].split("</script>")[0];
 assert.ok(!script.includes("await fetch("));assert.ok(!script.includes("webkitSpeechRecognition"));
 const store=new Map();
 const launch=()=>{const ctx=vm.createContext({crypto:webcrypto,localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},document:{querySelector:()=>null}});vm.runInContext(script,ctx);return vm.runInContext("({handle:(p,b)=>{const result=assistant.handle(p,b);localStorage.setItem('cb-enterprise-synthetic-v1',JSON.stringify(record));return result;}})",ctx);};
 const app=launch();const m=(message,extra={})=>app.handle("/message",{message,...extra});
 m("update phone");assert.ok(!m("🪐🪐").action);const p=m("0000000000",{control:"field_value"});
 assert.equal(p.action.stepUp,true);assert.equal(app.handle("/state").profile.phone,"");app.handle("/confirm",{token:p.action.token,code:"482916"});
 assert.equal(launch().handle("/state").profile.phone,"0000000000");
 const matches=m("find matching payments");assert.equal(matches.rows.length,2);const link=m("use the second one");assert.equal(link.rows.at(-1)[1],"DEP-619");m("cancel the change");assert.equal(app.handle("/state").linked,null);
});
