import fs from "node:fs";import {infer} from "./static/nlu.mjs";
const read=n=>fs.readFileSync(new URL(n,import.meta.url),"utf8").replace(/^\uFEFF/,"");
const model=JSON.parse(read("checkpoint.json"));let hit=0,total=0;
for(const line of read("dev-values.txt").trim().split(/\r?\n/).slice(1)){
 const gold={};const text=line.slice(line.indexOf("|")+1).replace(/\[(\w+)=([^|\]]+)\|([^\]]+)\]/g,(_,k,v,s)=>{gold[k]=v;return s;});
 const predicted=infer(text,model).slots.value;
 if(predicted===gold.value)hit++;else console.log(text,JSON.stringify({expected:gold.value??null,predicted:predicted??null}));
 total++;
}
console.log("Development value presence and exact match",hit,total);
