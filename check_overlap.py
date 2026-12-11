"""Count exact normalized overlap without importing evaluation examples into training."""
import re
import unicodedata
from pathlib import Path
from generate import generate, slot_training_rows
def normalize(text):
    return " ".join(unicodedata.normalize("NFKC",text).casefold().strip().strip(".?!।").split())
rows=generate()
train={normalize(" ".join(r["tokens"])) for r in rows+slot_training_rows(rows)}
for name in ["heldout.txt","fresh.txt","value-challenge.txt"]:
    p=Path(__file__).with_name(name)
    if not p.exists():continue
    matches=[]
    for line in p.read_text(encoding="utf-8-sig").splitlines():
        if not line or line.startswith("#"):continue
        text=re.sub(r"\[\w+=[^|\]]+\|([^\]]+)\]",r"\1",line.split("|",1)[1])
        if normalize(text) in train:matches.append(text)
    print(name,len(matches),"exact training matches",matches)
