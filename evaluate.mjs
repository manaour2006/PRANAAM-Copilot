import fs from "node:fs";
import {infer} from "./static/nlu.mjs";
const read=file=>fs.readFileSync(new URL(file,import.meta.url),"utf8").replace(/^\uFEFF/,"");
const fresh = process.argv.includes("--fresh");
const challenge = process.argv.includes("--value-challenge");
const model=JSON.parse(read("./checkpoint.json")),indices=[...model.intent.labels,"clarify"];
const matrix=Object.fromEntries(model.intent.labels.map(k=>[k,Object.fromEntries(indices.map(i=>[i,0]))]));
const counts={}, failures=[],slots={};let expectedValues=0, predictedValues=0, correctValues=0;
let label,total=0,correct=0,exact=0,annotated=0,annotatedExact=0,rejected=0;
function add(key,hit){const a=counts[key]??=[0,0];a[0]+=Number(hit);a[1]++;}
for(const line of read(challenge ? "./value-challenge.txt" : fresh ? "./fresh.txt" : "./heldout.txt").split(/\r?\n/)){
 if(!line)continue;if(line.startsWith("# ")){label=line.slice(2);continue;}
 const sep=line.indexOf("|"),language=line.slice(0,sep),expected={};
 const text=line.slice(sep+1).replace(/\[(\w+)=([^|\]]+)\|([^\]]+)\]/g,(_,key,value,span)=>{expected[key]=value;return span;});
 const result=infer(text,model),hit=label===result.intent;
 if(expected.value!==undefined)expectedValues++;
 if(result.slots.value!==undefined)predictedValues++;
 if(expected.value!==undefined && expected.value===result.slots.value)correctValues++;
 const keys=new Set([...Object.keys(expected),...Object.keys(result.slots)]);
 const full=[...keys].every(k=>result.slots[k]===expected[k]);
 for(const k of keys){const a=slots[k]??={correct:0,union:0};a.correct+=Number(expected[k]===result.slots[k]);a.union++;}
 if(Object.keys(expected).length){annotated++;annotatedExact+=Number(full);}
 total++;correct+=Number(hit);exact+=Number(full);matrix[label][result.intent]++;
 if(label==="out_of_scope" && ["out_of_scope","clarify"].includes(result.intent))rejected++;
 add("intent/"+label,hit);add("language/"+language,hit);
 if(!hit||!full)failures.push({text,language,expectedIntent:label,predicted:result.intent,confidence:result.confidence,expectedSlots:expected,predictedSlots:result.slots});
}
const report={expectedValues,predictedValues,correctValues,total,correct,perGroup:counts,confusionMatrix:matrix,exactSlots:exact,annotated,annotatedExact,slotValueMatches:slots,rejected,outOfScope:(counts["intent/out_of_scope"]??[0,0])[1],failures};
fs.writeFileSync(new URL(challenge ? "./value-evaluation.json" : fresh ? "./fresh-evaluation.json" : "./evaluation.json",import.meta.url),JSON.stringify(report,null,2));
console.log(JSON.stringify({...report,confusionMatrix:undefined,failures:failures.slice(0,3)},null,2));
