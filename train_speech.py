"""Train an offline command classifier on procedural phonetic audio."""
import json
from pathlib import Path
import numpy as np

COMMANDS = {
    "Show my passport": "sh oh m ai p ae s p or t",
    "Find matching payments": "f ai n d m ae ch ih ng p ey m eh n t s",
    "Explain my score": "eh k s p l ey n m ai s k or",
    "Show my activity": "sh oh m ai ae k t ih v ih t ee",
    "Cancel the change": "k ae n s eh l uh ch ey n j",
    "Why is this invoice pending?": "w ai ih z th ih s ih n v oy s p eh n d ih ng",
    "Edit my details": "eh d ih t m ai d ee t ey l z",
}
RATE=8000
BANDS=[190,285,420,570,730,910,1130,1400,1730,2110,2580,3120,3650]
FORMANTS={"oh":(450,950,2500),"ai":(740,1480,2560),"ae":(660,1750,2510),"or":(460,850,2410),"ih":(390,2000,2580),"ee":(275,2390,3000),"ey":(480,2180,2740),"eh":(560,1840,2480),"uh":(510,1250,2580),"oy":(410,1050,2700)}
def synth(words,rng):
    pitch=rng.uniform(90,225)
    scale=rng.uniform(.82,1.16)
    speed=rng.uniform(.76,1.32)
    chunks=[]
    for phone in words.split():
        n=int(RATE*speed*rng.uniform(.85,1.15)*(.112 if phone in FORMANTS else .065))
        t=np.arange(n)/RATE
        noise=rng.normal(0,1,n)
        if phone in FORMANTS or phone in {"m","n","ng","l","w","v","z","j","d"}:
            f=np.arange(1,int(3900/pitch)+1)*pitch
            centers=np.array(FORMANTS.get(phone,(300,1150,2150)))*scale
            w=(np.exp(-((f[:,None]-centers)/np.array([125,190,260]))**2) @ np.array([1,.65,.32]))+.07
            x=np.sin(2*np.pi*f[:,None]*t+rng.uniform(0,6,len(f))[:,None]).T@w
            x=x/(np.std(x)+1e-8)*(.32 if phone in FORMANTS else .14)+.025*noise
        elif phone in {"sh","ch","s","f","th"}:
            x=np.diff(noise,prepend=0)*(.17 if phone in {"s","sh","ch"} else .09)
            if phone in {"sh","ch"}:x=(x+np.roll(x,1))*.65
        else:
            x=noise*.27*np.exp(-t/.018)
        chunks.append(x*np.minimum(1,np.minimum(t,t[-1]-t)/.012))
    wave=np.concatenate(chunks)
    return np.clip(wave*rng.uniform(.45,1)+rng.normal(0,rng.uniform(.004,.024),len(wave)),-1,1)
def features(x):
    core=x.reshape(-1)[:len(x)//160*160].reshape(-1,160)
    energy=np.mean(core**2,axis=1)
    active=np.flatnonzero(energy>max(.000035,energy.max()*.022))
    if len(active)<5:return None
    core=core[active[0]:active[-1]+1]
    h=np.hanning(160)
    phases=2*np.pi*np.outer(np.arange(160)/RATE,BANDS)
    power=(core*h)@np.cos(phases)
    quadrature=(core*h)@np.sin(phases)
    f=np.log1p(power**2+quadrature**2)
    f-=f.mean(1,keepdims=True)
    f=f[np.round(np.linspace(0,len(f)-1,24)).astype(int)].flatten()
    return f/(np.linalg.norm(f)+1e-9)
def dataset(rng,count):
    rows=[];labels=[]
    for i,phones in enumerate(COMMANDS.values()):
        for _ in range(count):
            rows.append(features(synth(phones,rng)));labels.append(i)
    return np.array(rows),np.array(labels)
def train():
    train,target=dataset(np.random.default_rng(57),50)
    test,expected=dataset(np.random.default_rng(979),20)
    prototypes=np.array([train[target==i].mean(0) for i in range(len(COMMANDS))])
    prototypes/=np.linalg.norm(prototypes,axis=1,keepdims=True)
    scores=test@prototypes.T
    rejected=(scores.max(1)<.29) | ((np.sort(scores,axis=1)[:,-1]-np.sort(scores,axis=1)[:,-2])<.035)
    correct=(scores.argmax(1)==expected)&~rejected
    report={"training":len(train),"evaluation":len(test),"correct":int(correct.sum()),"rejected":int(rejected.sum()),"per_command":{label:int(correct[expected==i].sum()) for i,label in enumerate(COMMANDS)}}
    artifact={"rate":RATE,"bands":BANDS,"commands":list(COMMANDS),"prototypes":prototypes.round(7).tolist(),"threshold":.29,"margin":.035}
    base=Path(__file__).parent
    (base/"static/speech-model.mjs").write_text("export const speechModel = "+json.dumps(artifact,separators=(",",":"))+";\n",encoding="utf8")
    (base/"speech-evaluation.json").write_text(json.dumps(report,indent=2)+"\n",encoding="utf8")

    print(report)
if __name__=="__main__":train()
