import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "./host.mjs";
import {DatabaseSync} from "node:sqlite";
import fs from "node:fs";import os from "node:os";import path from "node:path";
test("HTTP normal entry, persisted state, tenant isolation, immutable SQLite audit",async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"cb-test-")),file=path.join(dir,"test.db");
 const server=createServer(file);await new Promise(r=>server.listen(0,"127.0.0.1",r));
 try{
 const base="http://127.0.0.1:"+server.address().port;
 const start=await fetch(base+"/api/copilot/state"),cookie=start.headers.get("set-cookie").split(";")[0];
 const post=async(endpoint,body,session=cookie)=>(await fetch(base+"/api/copilot/"+endpoint,{method:"POST",headers:{"content-type":"application/json",cookie:session},body:JSON.stringify(body)})).json();
 const p=await post("message",{message:"change my mail to sample@example.test",role:"owner",business_id:"different"});
 assert.equal((await post("confirm",{token:p.action.token,code:"482916"},"")).state,undefined);
 assert.equal((await post("confirm",{token:p.action.token,code:"482916"})).state.profile.email,"sample@example.test");
 assert.equal((await fetch(base+"/widget.js")).status,200);
 const db=new DatabaseSync(file);assert.equal(db.prepare("SELECT count(*) AS n FROM audit").get().n,2);assert.throws(()=>db.exec("DELETE FROM audit"),/append only/);db.close();
 }finally{await new Promise(r=>server.close(r));fs.rmSync(dir,{recursive:true});}
});
