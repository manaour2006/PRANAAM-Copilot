"""Train fastText-style learned feature embeddings and independent contextual token tagger."""
import os
os.environ["OPENBLAS_NUM_THREADS"]="1"
import json
from span import fit_span
import re
from pathlib import Path
import numpy as np
from generate import generate,TEMPLATES,slot_training_rows

ROOT=Path(__file__).parent
THRESHOLD=.64
def words(s):
 return [w.strip("?!,;:।") for w in s.lower().split() if w.strip("?!,;:।")]
def feats(tokens):
 out=[]
 for w in tokens:
  out.append("w:"+w)
  word="<"+w+">"
  out.extend("g:"+word[i:i+n] for n in (2,3,4) for i in range(len(word)-n+1))
 return sorted(set(out))
def tokenfeats(tokens,i):
 w=tokens[i]
 shape="mail" if "@" in w else "longnum" if w.isdecimal() and len(w)>6 else "num" if w.isdecimal() else "text"
 return feats([w])+["shape:"+shape,"prev:"+(tokens[i-1] if i else "^"),"next:"+(tokens[i+1] if i+1<len(tokens) else "$")]
def fit(rows,labels):
 rng=np.random.default_rng(72)
 vocab={k:i for i,k in enumerate(sorted({f for x,y in rows for f in x}))}
 unique={(tuple(x),y) for x,y in rows}
 samples=[(np.array([vocab[k] for k in x]),labels.index(y)) for x,y in sorted(unique)]
 emb=rng.normal(0,.12,(len(vocab),24)); out=rng.normal(0,.12,(24,len(labels)))
 for epoch in range(32):
  for j in rng.permutation(len(samples)):
   ids,y=samples[j]; scale=np.sqrt(len(ids)); h=emb[ids].sum(0)/scale
   z=h@out; d=np.exp(z-z.max());d/=d.sum();d[y]-=1
   delta=out@d
   out-=.09*np.outer(h,d);emb[ids]-=.09*delta/scale
 return dict(vocab=vocab,labels=labels,emb=emb.round(6).tolist(),out=out.round(6).tolist())
def categorical_terms(rows):
 lexicons={"fields":{},"choices":{}}
 for row in rows:
  words=row["tokens"];tags=row["tags"];i=0
  while i<len(words):
   end=i+1
   while end<len(words) and tags[end]==tags[i]:end+=1
   if tags[i].startswith(("F_","C_")):
    kind="fields" if tags[i].startswith("F_") else "choices"
    lexicons[kind].setdefault(tags[i][2:],set()).add(" ".join(words[i:end]).lower())
   i=end
 return {kind:{label:"|".join(sorted(terms)) for label,terms in group.items()} for kind,group in lexicons.items()}
def train():
 rows=generate(); sentences=[];tags=[]
 for row in rows:
  t=words(" ".join(row["tokens"]));sentences.append((feats(t),row["intent"]))
  tags.extend((tokenfeats(t,i),tag) for i,tag in enumerate(row["tags"]))
 slotrows=slot_training_rows(rows)
 presence=fit([(feats(words(" ".join(r["tokens"]))),"present" if "V" in r["tags"] else "absent") for r in slotrows],["absent","present"])
 model={"presence":presence,"lexicons":categorical_terms(rows),"span":fit_span(slotrows),"threshold":THRESHOLD,"intent":fit(sentences,list(TEMPLATES)),"slot":fit(tags,sorted(set(y for _,y in tags)))}
 (ROOT/"checkpoint.json").write_text(json.dumps(model,separators=(",",":"),ensure_ascii=False),encoding="utf-8")
 print(f"Trained on {len(rows)} synthetic rows, {len(set(tuple(r['tokens']) for r in rows))} distinct token sequences, 11 intents.")
if __name__=="__main__":train()
