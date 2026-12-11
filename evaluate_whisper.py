"""Evaluate consented WAVs against references. Emits aggregate metrics, never transcripts."""
import argparse
import collections
import json
import time
from pathlib import Path
from whisper_worker import Transcriber

def distance(a,b):
    row=list(range(len(b)+1))
    for i,left in enumerate(a,1):
        following=[i]
        for j,right in enumerate(b,1):
            following.append(min(row[j]+1,following[-1]+1,row[j-1]+(left!=right)))
        row=following
    return row[-1]

def evaluate(manifest):
    engine=Transcriber()
    engine.load()
    groups=collections.defaultdict(collections.Counter)
    for line in manifest.read_text(encoding="utf-8-sig").splitlines():
        item=json.loads(line)
        if item["source"]=="human" and item.get("consent") is not True:
            raise ValueError("Explicit consent required for human samples")
        group=groups[(item["source"],item["language"])]
        group["attempts"]+=1
        if "capture_failed" in item:group["capture_attempts"]+=1
        if item.get("capture_failed"):
            group["capture_failures"]+=1
            continue
        start=time.monotonic()
        try:text=engine.run((manifest.parent/item["wav"]).read_bytes(),item.get("hint"))["text"]
        except ValueError:text=""
        group["ms"]+=(time.monotonic()-start)*1000
        ref=item["reference"];expected=ref.casefold().split();actual=text.casefold().split()
        group.update(files=1,empty=int(not text),wordErrors=distance(expected,actual),words=len(expected),charErrors=distance(ref,text),chars=len(ref))
        for identifier in item.get("identifiers",[]):
            import re
            group["identifiers"]+=1
            group["exact"]+=bool(re.search(r"(?<!\w)"+re.escape(identifier)+r"(?!\w)",text))
    for label,g in groups.items():
        def ratio(a,b):return g[a]/g[b] if g[b] else None
        print(json.dumps(dict(group=label,counts=dict(g),WER=ratio("wordErrors","words"),CER=ratio("charErrors","chars"),identifierExact=ratio("exact","identifiers"),meanMs=ratio("ms","files"),emptyRate=ratio("empty","files"),captureFailureRate=ratio("capture_failures","capture_attempts"))))
if __name__=="__main__":
    parser=argparse.ArgumentParser();parser.add_argument("manifest",type=Path)
    evaluate(parser.parse_args().manifest)

