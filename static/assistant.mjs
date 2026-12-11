import {infer, lexiconMatch} from "./nlu.mjs";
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
    const invoiceFollowUp = /^(?:explain (?:the|that) discrepanc(?:y|ies)|what (?:about|is) (?:the )?(?:shipment|tax|outstanding balance|total)(?: reference)?)\s*[?.!]*$/iu.test(raw);
    const previousInvoice=r.lastInvoiceTopic;
    delete r.lastInvoiceTopic;
    if (invoiceFollowUp && previousInvoice) n.intent="explain_invoice";
    const reply=(text,rows=[],suggestions=[])=>({text,rows,suggestions});
    const clarification=()=>reply("Which passport task do you mean?",[],["Show my passport","Edit my details","Find matching payments","Show my activity"]);
    const explicitInvoice = /\b(?:invoice|bill)\s*(?:(?:number|no\.?)\s*)?#?\s*(\d+)\b/i.exec(raw);
    const inv=explicitInvoice?.[1]||s.invoice||(invoiceFollowUp && previousInvoice)||d.invoice||String(body.invoiceId??"104");
    // An explicitly requested value is literal form data. A low-confidence
    // utterance still needs an explicit field-value submission before preview.
    if(d.phase==="value" && body.control==="field_value") {
      return t.propose(c,"edit",d.field,raw,channel);
    }
    const ownerQuestion = /^(?:(?:what is|what['’]s|show(?: me)?|tell me)\s+(?:(?:the|my)\s+)?(?:name of (?:the |my )?(?:business )?owner|(?:business )?owner(?:['’]s)? name)|who (?:is|owns) (?:the |my |this )?(?:business owner|owner|business))\s*[?!.]*$/iu;
    if (ownerQuestion.test(raw)) return reply(t.get_passport(c).profile["owner name"] || "No owner name is on file.");
    const assignment = /^(?:please\s+)?(?:(?:change|set|update|rename)\s+(?:(?:my|the)\s+)?(business name|owner name|address)\s+to|(?:(?:my|the)\s+)?(business name|owner name)\s+is)\s+(.+)$/iu.exec(raw);
    if (assignment) {
      const field = (assignment[1] || assignment[2]).toLowerCase();
      const value = assignment[3].replace(/[.!?।]$/u, "").trim();
      return t.propose(c, "edit", field, value, channel);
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
    if(n.intent==="read_passport" || n.intent==="preview_lender_share"){
      if (/\bwho (?:can see|has access to)|\b(?:is|has) (?:my |the )?(?:business )?passport (?:been )?shared|\bis (?:my |the )?passport private/i.test(raw)) {
        return reply(r.shared ? "Your passport is shared with the demo lender." : "Your passport is private. Lender access has not been shared.");
      }
    }
    if(n.intent==="read_passport"){
      const profile=t.get_passport(c).profile;
      const requested = new Set();
      for (const part of raw.split(/\s+(?:and|as well as)\s+|[,;&]/iu)) {
        const tokens = part.toLowerCase().replace(/[?!.,।]/gu," ").trim().split(/\s+/u);
        let field = lexiconMatch(tokens,this.model.lexicons.fields)?.label.replaceAll("_"," ");
        if (/\bname of (?:the |my |this )?(?:business|company|firm|shop)\b/i.test(part)) field="business name";
        if (/\bname of (?:the |my )?owner\b/i.test(part)) field="owner name";
        if (field) requested.add(field);
      }
      if (!requested.size && s.field) requested.add(s.field);
      if (requested.size===1) {
        const [field]=requested;
        return reply(profile[field] || "No "+field+" is on file.");
      }
      const selected=requested.size ? [...requested] : Object.keys(profile);
      return reply(requested.size ? "Requested passport details" : "Current passport · "+c.business_id,
        selected.map(field=>[field,profile[field]||"Evidence unavailable"]));
    }
    if(n.intent==="explain_score"){
      const scores=t.get_passport(c).scores,prev=scores.at(-2),cur=scores.at(-1);
      if (!cur) return reply("No score is on file.");
      if (/^(?:what(?: is|'s|’s)|show(?: me)?|tell me) (?:my |the )?(?:current |latest )?(?:business |credibility )?score[?!.]*$/i.test(raw)) return reply(String(cur.score));
      if(!prev)return reply("The current score is "+cur.score+". An earlier snapshot is needed to explain a change.");
      const factors=Object.keys({...prev.factors,...cur.factors});
      const changes=factors.filter(k=>Number.isFinite(prev.factors[k]) && Number.isFinite(cur.factors[k]) && prev.factors[k]!==cur.factors[k])
        .map(k=>k+" moved from "+prev.factors[k]+" to "+cur.factors[k]);
      const summary=cur.id+" ("+cur.version+") compared with "+prev.id+" ("+prev.version+"). Score moved from "+prev.score+" to "+cur.score+".";
      return reply(summary+(changes.length?" Recorded factor changes: "+changes.join(", ")+".":""),
        factors.map(k=>[k,(prev.factors[k]??"Unavailable")+" → "+(cur.factors[k]??"Unavailable")]));
    }
    if(n.intent==="explain_invoice"){
      const i=t.explain_invoice_status(c,inv);
      r.lastInvoiceTopic=i.id;
      const money = amount => "₹" + amount.toLocaleString("en-IN");
      const outstanding = i.total - i.matched;
      if (/\bhow much (?:do i owe|is (?:still )?(?:due|outstanding|unmatched))|\bwhat(?: is|'s|’s) (?:the )?(?:outstanding|remaining) balance/i.test(raw)) {
        return reply("The outstanding balance on invoice "+i.id+" is "+money(outstanding)+".");
      }
      if (/^(?:what|show|give|tell)\b/i.test(raw)) {
        const reference = /\b(shipment|tax)\b(?:\s+(?:id|reference|record))?/i.exec(raw);
        if(reference && !/\band\b/i.test(raw)){
          const field=reference[1].toLowerCase();
          return reply(i[field] || "No "+field+" reference is on file for invoice "+i.id+".");
        }
        if (/\btotal\b/i.test(raw) && !/\band\b/i.test(raw)) return reply("Invoice "+i.id+" totals "+money(i.total)+".");
      }
      const amounts = "Invoice " + i.id + " totals " + money(i.total) + ". Payment records account for " + money(i.matched) + ".";
      const explanation = i.linked
        ? " Payment " + i.linked + " is linked. The outstanding balance is " + money(outstanding) + "."
        : " That leaves " + money(outstanding) + " without a linked payment record. To verify the balance, review the matching payments and confirm which one belongs to this invoice.";
      return reply(amounts + explanation, [["Shipment",i.shipment||"Evidence unavailable"],["Tax",i.tax||"Evidence unavailable"],["Payment",i.linked||"Unlinked"],["Outstanding",money(outstanding)]],i.linked?[]:["Find matching payments"]);
    }
    if(["find_payments","link_payment"].includes(n.intent)){
      const candidates=t.find_matching_payments(c,inv);
      if(!candidates.length)return reply("No matching payment evidence for invoice "+inv+".");
      const reference=/\bDEP-[\w-]+\b/i.exec(raw)?.[0].toUpperCase();
      if(n.intent==="link_payment" && (s.choice || reference)){
        const explicit=candidates.find(x=>x.id===reference);
        if(reference && !explicit)return reply("Payment "+reference+" is not a matching candidate for invoice "+inv+".");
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
      return reply(candidates.length+" matching deposit"+(candidates.length===1?"":"s")+" for invoice "+inv+". Compare the references before choosing a payment.",candidates.map(p=>[p.id,p.date+" · ₹"+p.amount+" · "+p.reference]),candidates.map(p=>"Link payment "+p.id));
    }
    if(n.intent==="preview_lender_share"){
      if(body.control==="request_demo_share")return t.propose(c,"share","demo lender",true,channel);
      return {...reply("The demo lender would see the business name, score and invoice statuses. "+(r.shared?"Lender access is currently shared.":"Your passport is currently private."),t.preview_disclosure(c)),offerShare:true};
    }
    if(n.intent==="activity_history"){
      const events=t.get_activity_log(c);
      if (/\b(?:last|latest|most recent)\s+(?:change|update|edit)\b/i.test(raw)) {
        const last=events.filter(e=>e.status==="confirmed").at(-1);
        return reply(last?"Last saved change: "+last.target+" · "+last.after+".":"There are no saved changes yet.");
      }
      if(!events.length)return reply("There is no recorded activity yet.");
      return reply("Recorded activity, most recent first.",events.reverse().map(e=>[e.target,e.time+" · "+e.status+" · "+e.action_id]));
    }
    return clarification();
  }
}
