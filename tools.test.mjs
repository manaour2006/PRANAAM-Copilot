import test from "node:test";
import assert from "node:assert/strict";
import {Tools,MemoryRepository,seed} from "./static/tools.mjs";
const setup=()=>{const r=seed("demo-user","demo-biz"),c={user_id:r.user_id,business_id:r.business_id,role:r.role};return {r,c,t:new Tools(new MemoryRepository(r))};};
test("scope and role on all eight tools",()=>{
 const {t,c,r}=setup();
 for(const [name,args] of Object.entries({get_passport:[],list_invoices:[],explain_invoice_status:["104"],find_matching_payments:["104"],preview_disclosure:[],get_activity_log:[],link_payment:["x"],update_profile:["x"]})){
  for(const bad of [{business_id:"other"},{user_id:"other"},{role:"viewer"}])assert.throws(()=>t[name]({...c,...bad},...args),/denied/i);
 }
 r.role=c.role="viewer";assert.ok(t.get_passport(c));assert.throws(()=>t.propose(c,"edit","address","Demo","text"),/permission/);
});
test("step-up, replay, immutable audit reads and diff",()=>{
 const {t,c,r}=setup();const propose=()=>t.propose(c,"edit","email","a@example.test","text").action.token;
 let token=propose();assert.equal(r.profile.email,"");assert.throws(()=>t.confirm(c,token,"bad","text"));token=propose();
 t.confirm(c,token,"482916","text");assert.throws(()=>t.confirm(c,token,"482916","text"));
 const events=t.get_activity_log(c);assert.deepEqual(events.map(e=>e.status),["proposed","step-up denied","canceled","proposed","confirmed"]);events.pop();assert.equal(r.events.length,5);assert.equal(r.events.at(-1).before,"");
});
test("payment match, validation and versioned evidence",()=>{
 const {t,c}=setup();assert.throws(()=>t.propose(c,"edit","phone","abcdefg","text"));assert.throws(()=>t.propose(c,"link","104","missing","text"));
 const p=t.propose(c,"link","104","DEP-619","text");t.link_payment(c,p.action.token,null,"text");assert.equal(t.explain_invoice_status(c,"104").matched,200000);assert.equal(t.get_passport(c).scores.length,2);
});
