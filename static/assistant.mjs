import {infer} from "./nlu.mjs";
import {fields} from "./tools.mjs";
export class Assistant{
  constructor(tools,context,model){this.t=tools;this.c=context;this.model=model;}
  snapshot(){
    const {t,c}=this,r=t.repo.load(c),inv=t.explain_invoice_status(c,"104");
    return {profile:t.get_passport(c).profile,status:inv.linked?"Verified":"Needs evidence",linked:inv.linked,shared:r.shared,activity:t.get_activity_log(c).map(e=>e.status+" · "+e.target+" · "+e.action_id)};
  }
  handle(path,body={}){
    const channel=body.channel==="voice"?"voice":"text";
    try{
      if(path==="/state")return this.snapshot();
      const result=path==="/confirm"?this.t.confirm(this.c,body.token,body.code,channel):this.message(body,channel);
      return {...result,state:this.snapshot()};
    }catch(e){return {text:e.message};}
  }
  message(body,channel){
    const {t,c}=this,r=t.repo.load(c),d=r.dialog;
    if(typeof body.message!=="string"||!body.message.trim()||body.message.length>4000)throw Error("Enter 1–4000 characters.");
    if(body.control==="cancel_proposal"){
      if(!r.pending || body.token!==r.pending.token)throw Error("That proposal is no longer active.");
      t.cancel(c,channel);return {text:"Canceled."};
    }
    const raw=body.message.trim();
    if(body.control==="field_value" && d.phase!=="value")throw Error("That field prompt is no longer active.");
    const n=infer(raw,this.model),s=n.slots;
    const reply=(text,rows=[],suggestions=[])=>({text,rows,suggestions});
    const clarification=()=>reply("Which passport task do you mean?",[],["Show my passport","Edit my details","Find matching payments","Show my activity"]);
    const inv=s.invoice||d.invoice||String(body.invoiceId??"104");
    // An explicitly requested value is literal form data. A low-confidence
    // utterance still needs an explicit field-value submission before preview.
    if(d.phase==="value" && body.control==="field_value") {
      return t.propose(c,"edit",d.field,raw,channel);
    }
    if(n.intent==="cancel"){t.cancel(c,channel);return reply("Canceled.");}
    if(n.intent==="confirm"){
      const p=r.pending;
      return p?{text:p.stepUp?"Review and enter demo code 482916.":"Confirm the proposed change.",rows:[["Before",String(p.before??"Unlinked")],["After",String(p.after)]],action:{token:p.token,kind:p.kind,stepUp:p.stepUp}}:reply("There is no active proposal.");
    }
    if(["clarify","out_of_scope"].includes(n.intent))return clarification();
    if(d.phase==="value" && n.intent==="edit_field" && s.value && !s.field)
      return t.propose(c,"edit",d.field,s.value,channel);
    if(n.intent==="edit_field"){
      const field=s.field||d.field||(r.pending?.kind==="edit"?r.pending.target:null);
      const value=s.value||d.value;
      if(!field||!value){
        t.cancel(c,channel);
        r.dialog={phase:field?"value":"field",field,value};
        return {...reply(field?"What is the complete new "+field+"?":"Which profile field should change?",[],field?[]:fields),valueField:field||undefined};
      }
      return t.propose(c,"edit",field,value,channel);
    }
    if(n.intent==="read_passport"){
      const profile=t.get_passport(c).profile;
      return reply("Current passport · "+c.business_id,Object.entries(profile).filter(([k])=>!s.field||s.field===k).map(([k,v])=>[k,v||"Evidence unavailable"]));
    }
    if(n.intent==="explain_score"){
      const scores=t.get_passport(c).scores,prev=scores.at(-2),cur=scores.at(-1);
      if(!cur||!prev)return reply("Two snapshots are required to explain a change.");
      return reply(cur.id+" ("+cur.version+") compared with "+prev.id+" ("+prev.version+"). Score moved from "+prev.score+" to "+cur.score+".",Object.entries(cur.factors).map(([k,v])=>[k,Object.hasOwn(prev.factors,k)?prev.factors[k]+" → "+v:"Earlier contribution unavailable"]));
    }
    if(n.intent==="explain_invoice"){
      const i=t.explain_invoice_status(c,inv);
      return reply("Invoice "+i.id+" · "+(i.linked?"verified":"payment evidence incomplete"),[["Shipment",i.shipment||"Evidence unavailable"],["Tax",i.tax||"Evidence unavailable"],["Payment",i.linked||"Unlinked"],["Outstanding","₹"+(i.total-i.matched).toLocaleString("en-IN")]],["Find matching payments"]);
    }
    if(["find_payments","link_payment"].includes(n.intent)){
      const candidates=t.find_matching_payments(c,inv);
      if(!candidates.length)return reply("No matching payment evidence for invoice "+inv+".");
      if(n.intent==="link_payment" && s.choice){
        const explicit=candidates.find(x=>raw.toUpperCase().split(/\s+/).includes(x.id));
        const shown=d.phase==="choice" && d.invoice===inv ? d.ids : null;
        const p=explicit || (shown && candidates.find(x=>x.id===shown[s.choice==="first"?0:1]));
        if(!explicit&&!shown){
          r.dialog={phase:"choice",invoice:inv,ids:candidates.map(x=>x.id)};
          return reply("Choose a payment for invoice "+inv,candidates.map(x=>[x.id,x.date]),candidates.map(x=>"Link payment "+x.id));
        }
        if(!p)return reply("That candidate is unavailable.");
        return t.propose(c,"link",inv,p.id,channel);
      }
      r.dialog={phase:"choice",invoice:inv,ids:candidates.map(x=>x.id)};
      return reply("Candidate deposits for invoice "+inv,candidates.map(p=>[p.id,p.date+" · ₹"+p.amount+" · "+p.reference]),candidates.map(p=>"Link payment "+p.id));
    }
    if(n.intent==="preview_lender_share"){
      if(body.control==="request_demo_share")return t.propose(c,"share","demo lender",true,channel);
      return {...reply("Disclosure preview for "+c.business_id,t.preview_disclosure(c)),offerShare:true};
    }
    if(n.intent==="activity_history")return reply("Activity for "+c.business_id,t.get_activity_log(c).map(e=>[e.action_id,e.time+" · "+e.status+" · "+e.target]));
    return clarification();
  }
}
