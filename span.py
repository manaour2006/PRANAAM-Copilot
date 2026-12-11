"""Binary span model training features. The runtime scores all contiguous value spans."""
import math
import numpy as np
from collections import Counter

def shape(w):
 if "@" in w:return "mail"
 if w.replace("+","").isdigit():return "digits"
 return "word"
def spanfeatures(t,a,b,field,ordinary):
 t=[w.lower().strip("?!.;।") if "@" not in w else w.lower() for w in t]
 l=t[a-1] if a else "^";r=t[b] if b<len(t) else "$"
 inside=t[a:b]
 return ["anyMail="+str(any("@" in w for w in inside)), "onlyMail="+str(len(inside)==1 and shape(inside[0])=="mail"),
  "onlyDigits="+str(len(inside)==1 and shape(inside[0])=="digits"),"tailWord="+r+"/"+field,"headWord="+l+"/"+field,"bias","left="+l,"right="+r,"edges="+l+"/"+r,
  "left2="+"/".join(t[max(0,a-2):a]),"right2="+"/".join(t[b:b+2]),
  "begin="+str(a==0),"end="+str(b==len(t)),"len="+str(min(5,b-a)),
  "shape="+shape(inside[0]),"shapeField="+field+"/"+shape(inside[0]),
  "common="+str(min(3,sum(w in ordinary for w in inside))),
  "firstCommon="+str(inside[0] in ordinary),"lastCommon="+str(inside[-1] in ordinary),
  "leftCommon="+str(l in ordinary),"rightCommon="+str(r in ordinary)]
def fit_span(rows):
 ordinary={w.lower() for row in rows for w,tag in zip(row["tokens"],row["tags"]) if tag!="V"}
 rng=np.random.default_rng(91)
 vocab={}; data=[]
 for row in rows:
  if row["intent"]!="edit_field":continue
  t=row["tokens"]; tags=row["tags"]; field=next((q[2:].replace("_"," ") for q in tags if q.startswith("F_")),"")
  gold=[i for i,v in enumerate(tags) if v=="V"]
  spans=[(a,b) for a in range(len(t)) for b in range(a+1,min(len(t),a+10)+1)]
  rng.shuffle(spans); pairs=spans[:14]
  if gold:
   a,b=gold[0],gold[-1]+1
   pairs.extend((i,j) for i,j in [(a,b),(a,b),(a-1,b),(a+1,b),(a,b-1),(a,b+1)] if 0<=i<j<=len(t))
  for a,b in pairs:
   x=spanfeatures(t,a,b,field,ordinary);ids=[vocab.setdefault(k,len(vocab)) for k in x]
   data.append((ids,int(bool(gold) and a==gold[0] and b==gold[-1]+1)))
 w=np.zeros(len(vocab))
 for epoch in range(6):
  for i in rng.permutation(len(data)):
   ids,y=data[i];z=w[ids].sum();err=y-1/(1+math.exp(-max(-30,min(30,z))))
   w[ids]+=.04*err
 return {"weights":{k:round(w[i],5) for k,i in vocab.items()},"ordinary":sorted(ordinary)}
