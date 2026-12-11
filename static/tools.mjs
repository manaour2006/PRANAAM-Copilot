export const fields = ["business name","owner name","email","phone","address"];
export function seed(user_id, business_id) {
  return {user_id,business_id,role:"owner",profile:{"business name":"Sunrise Textiles","owner name":"","email":"","phone":"","address":""},
    invoices:{"104":{id:"104",total:200000,matched:120000,shipment:"SHIP-104",tax:"TAX-104",note:"Synthetic invoice",linked:null}},
    payments:{"DEP-420":{id:"DEP-420",amount:80000,date:"Dec 4",reference:"Sample remittance A"},"DEP-619":{id:"DEP-619",amount:80000,date:"Dec 6",reference:"Sample remittance B"}},
    uploads:[],scores:[{id:"SCORE-1",version:"v1",score:73,factors:{base:50,stability:15,coverage:8}},{id:"SCORE-2",version:"v1",score:78,factors:{base:50,stability:18,coverage:10}}],
    events:[],pending:null,dialog:{phase:"idle"},shared:false};
}
const clone=x=>JSON.parse(JSON.stringify(x));
function ensure(ok,message){if(!ok)throw Error(message);}
export class MemoryRepository {
  constructor(record){this.record=record;}
  load(ctx,write=false){
    const r=this.record;
    ensure(ctx && ctx.user_id===r.user_id && ctx.business_id===r.business_id && ctx.role===r.role && ["owner","viewer"].includes(ctx.role),"Access denied.");
    ensure(!write || ctx.role==="owner","Owner permission required.");
    return r;
  }
}
export function validate(field,value){
  ensure(fields.includes(field) && typeof value==="string" && value===value.trim() && value.length>0 && value.length<=160 && !/[\x00-\x1f\x7f]/.test(value),"Enter a valid field and value.");
  if(field==="email")ensure(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),"Enter a valid email.");
  if(field==="phone")ensure(/^\+?[\d ()-]+$/.test(value) && /^\d{7,15}$/.test(value.replace(/\D/g,"")),"Enter a valid phone number.");
}
export class Tools {
  constructor(repo,stepUp=(_ctx,code)=>code==="482916"){this.repo=repo;this.stepUp=stepUp;}
  get_passport(c){const r=this.repo.load(c);return {profile:clone(r.profile),scores:clone(r.scores)};}
  list_invoices(c){return Object.keys(this.repo.load(c).invoices);}
  explain_invoice_status(c,id){
    const r=this.repo.load(c);ensure(typeof id==="string" && /^\d{1,12}$/.test(id) && Object.hasOwn(r.invoices,id),"Invoice evidence unavailable.");
    return clone(r.invoices[id]);
  }
  find_matching_payments(c,id){
    const invoice=this.explain_invoice_status(c,id);
    return Object.values(this.repo.load(c).payments).filter(p=>!invoice.linked && p.amount===invoice.total-invoice.matched).map(clone);
  }
  preview_disclosure(c){const r=this.repo.load(c);return [["Business",r.profile["business name"]],["Score",String(r.scores.at(-1)?.score ?? "Unavailable")],...this.list_invoices(c).map(id=>["Invoice "+id,r.invoices[id].linked?"Verified":"Needs evidence"])];}
  get_activity_log(c){return clone(this.repo.load(c).events);}
  #event(c,r,p,status,channel){
    r.events.push({action_id:p.token,user_id:c.user_id,business_id:c.business_id,role:c.role,channel,time:new Date().toISOString(),status,what:p.kind,target:p.target,before:p.before,after:p.after});
  }
  cancel(c,channel){
    const r=this.repo.load(c,true);
    if(r.pending)this.#event(c,r,r.pending,"canceled",channel);
    r.pending=null;r.dialog={phase:"idle"};
  }
  propose(c,kind,target,value,channel){
    const r=this.repo.load(c,true);
    let before;
    if(kind==="edit"){validate(target,value);before=r.profile[target];}
    else if(kind==="link"){
      ensure(this.find_matching_payments(c,target).some(p=>p.id===value),"Matching payment evidence unavailable.");
      before=this.explain_invoice_status(c,target).linked;
    }else {ensure(kind==="share" && target==="demo lender" && value===true,"Unknown action.");before=r.shared;}
    ensure(before!==value,"That value is already recorded.");
    this.cancel(c,channel);
    const p={token:crypto.randomUUID(),kind,target,before,after:value,expires:Date.now()+180000,
      stepUp:kind==="share" || (kind==="edit" && ["email","phone"].includes(target))};
    r.pending=p;r.dialog={phase:"review"};this.#event(c,r,p,"proposed",channel);
    return {text:p.stepUp?"Review the change. Enter demo code 482916 to confirm.":"Review the change before saving.",rows:[["Record",target],["Before",String(before??"Unlinked")],["After",String(value)]],action:{token:p.token,kind,stepUp:p.stepUp}};
  }
  update_profile(c,token,code,channel){return this.#apply(c,"edit",token,code,channel);}
  link_payment(c,token,code,channel){return this.#apply(c,"link",token,code,channel);}
  confirm(c,token,code,channel){
    const p=this.repo.load(c,true).pending;
    ensure(p && typeof token==="string" && p.token===token,"No matching active proposal.");
    if(p.kind==="edit")return this.update_profile(c,token,code,channel);
    if(p.kind==="link")return this.link_payment(c,token,code,channel);
    return this.#apply(c,"share",token,code,channel);
  }
  #apply(c,kind,token,code,channel){
    const r=this.repo.load(c,true),p=r.pending;
    ensure(p && p.kind===kind && p.token===token,"Confirmation required.");
    if(p.expires<Date.now()){this.cancel(c,channel);throw Error("Proposal expired.");}
    if(p.stepUp && !this.stepUp(c,code)){this.#event(c,r,p,"step-up denied",channel);this.cancel(c,channel);throw Error("Verification failed. Request a new proposal.");}
    if(kind==="edit"){
      validate(p.target,p.after);ensure(r.profile[p.target]===p.before,"Profile changed. Review again.");r.profile[p.target]=p.after;
    }else if(kind==="link"){
      const payment=this.find_matching_payments(c,p.target).find(x=>x.id===p.after);
      ensure(payment,"Payment no longer matches.");
      const inv=r.invoices[p.target];inv.linked=payment.id;inv.matched+=payment.amount;
    }else r.shared=true;
    this.#event(c,r,p,"confirmed",channel);r.pending=null;r.dialog={phase:"idle"};
    return {text:"Saved "+p.target+" · "+p.after+"."};
  }
}
