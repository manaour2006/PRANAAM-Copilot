"""Synthetic templates. Square brackets are annotated spans; never read evaluation data."""
import json
import random
import re
from families import FAMILIES

FIELDS = {
 "email": "email|mail|e-mail|email address|मेल|ईमेल|mail id|emial",
 "phone": "phone|mobile|phone number|contact number|फोन|मोबाइल|phne",
 "business_name": "business name|company name|firm name|shop name|व्यापार का नाम|कंपनी का नाम|biz name",
 "owner_name": "owner name|my name|मालिक का नाम|contact name|mera naam|owner ka naam",
 "address": "address|postal address|business address|पता|pata|adress"
}
VALUES = {"email":"demo@example.test|sample@example.invalid","phone":"0000000000|0000000001","address":"Sample Lane|Demo Road","business_name":"Sample Looms|Demo Works","owner_name":"Demo Owner|Sample Owner"}
TEMPLATES = {
"read_passport":"show my passport|read my profile|list business details|what is my {field}|passport dikhao|मेरी जानकारी दिखाओ|पासपोर्ट खोलो|show actions|help",
"edit_field":"change my {field} to {value}|update {field}|set {field} as {value}|my {field} is {value}|actually use {value}|make it {value}|{field} badlo|{field} ko {value} karo|मेरा {field} बदलो|{field} को {value} करो|edit my details|{field}|{value}|change it to {value}",
"explain_invoice":"why is invoice {invoice} pending|explain bill {invoice}|invoice status|list invoices|invoice {invoice} ka status batao|बिल {invoice} क्यों लंबित है|चालान की स्थिति दिखाओ",
"find_payments":"find matching payments|list candidate deposits for invoice {invoice}|show bank entries|payment dhundo|भुगतान खोजो|जमा राशि दिखाओ",
"link_payment":"link payment {choice}|use the {choice}|choose {choice}|{choice} wala lagao|भुगतान जोड़ो {choice}|{choice} चुनो|{choice}",
"explain_score":"explain my score|why did my rating change|show score factors|score kyun badla|स्कोर क्यों बदला|अंक समझाओ",
"preview_lender_share":"what will the lender see|preview disclosure|show lender view|lender ko kya dikhega|ऋणदाता को क्या दिखेगा|साझा विवरण दिखाओ",
"activity_history":"show my activity|read audit log|list recent changes|history dikhao|बदलाव का इतिहास दिखाओ|गतिविधि दिखाओ",
"confirm":"yes|save change|go ahead|confirm it|apply it|haan pakka|save karo|हाँ मंजूर|पुष्टि करो",
"cancel":"no|cancel the change|never mind|stop editing|rehne do|mat karo|रद्द करो|मत बदलो",
"out_of_scope":"book a flight|write a poem|weather tomorrow|tell me a joke|delete all accounts|raise my score|loan approve karo|गाना सुनाओ|मौसम बताओ|पासवर्ड चुरा लो"
}
CHOICES={"first":"first one|first|1st|pehla|पहला|DEP-420|December 4","second":"second one|second|2nd|doosra|दूसरा|DEP-619|December 6"}
FIELDS["phone"]+="|मोबाइल नंबर|फोन नंबर|संपर्क नंबर|telephone number"
FIELDS["email"]+="|email ID|ईमेल पता"
FIELDS["owner_name"]+="|owner’s name|मालिक नाम"
CHOICES["first"]+="|पहली|पहले|pehli|pehla wala|first deposit"
CHOICES["second"]+="|दूसरी|दूसरे|doosri|dusra|dusri|second deposit"
VALUES["business_name"]+="|Indigo Spindle Co|Aster Kilns|नमूना धागा|कल्पित उद्योग"
VALUES["owner_name"]+="|Sample Person|Example Owner Q|कल्पित मालिक"
VALUES["address"]+="|42 Sample Row|Test Avenue West|काल्पनिक गली|डेमो नगर"
def generate():
 rng=random.Random(817)
 rows=[]
 for label, seq in TEMPLATES.items():
  for i in range(2000):
   field=rng.choice(list(FIELDS)); choice=rng.choice(list(CHOICES))
   spans={"field":("F_"+field,rng.choice(FIELDS[field].split("|"))),"value":("V",rng.choice(VALUES[field].split("|"))),"invoice":("I",str(rng.choice([104,205,306]))),"choice":("C_"+choice,rng.choice(CHOICES[choice].split("|")))}
   pool=seq.split("|") if i%4==0 else FAMILIES[label].strip().splitlines()
   template=re.sub(r"<([^>]+)>",lambda m:rng.choice(m[1].split("/")),rng.choice(pool))
   if i%11==0:template+=" "+rng.choice(["please","zara","जी","for me","dhanyavaad"])
   parts=[]; tags=[]
   for part in re.split(r"(\{\w+\})",template):
    tag,fragment=spans[part[1:-1]] if part.startswith("{") else ("O",part)
    tokens=fragment.split()
    if tag=="O" and i%7==0:
     tokens=[t[:1]+t[2]+t[1]+t[3:] if t.isascii() and len(t)>4 else t for t in tokens]
    parts.extend(tokens);tags.extend([tag]*len(tokens))
   if i%3==0: parts.insert(0,"please");tags.insert(0,"O")
   rows.append({"intent":label,"tokens":parts,"tags":tags})
 return rows
if __name__=="__main__":
 print(json.dumps(generate(),ensure_ascii=False))
def slot_training_rows(rows):
    """Additional contrast examples for commands, filler and supplied literal values."""
    rng=random.Random(9401)
    bases=[r for r in rows if r["intent"]=="edit_field"]
    extra=[]
    polite=["if possible","for now","a little later","kindly","whenever possible","today","right away","immediately","as soon as possible","soon","bhai","na","zara","abhi","yaar","जी","जल्दी","अभी","कृपया","न","आज","जल्द"]
    for i in range(5500):
        row=rng.choice(bases)
        tokens=list(row["tokens"]);tags=list(row["tags"])
        if i%3==0:
            field=rng.choice(list(FIELDS))
            fieldwords=rng.choice(FIELDS[field].split("|")).split()
            before,after=rng.choice([
                ("I'd like my","changed"),("Can we edit the",""),("I was wondering if you could update my",""),
                ("My","needs updating"),("The registered","needs correcting"),("Please revise the","when convenient"),
                ("","change karna hai mujhe"),("","update karoge kya"),("mera","badalna hai"),
                ("मेरा","बदल दीजिए"),("","सुधारें"),("","बदल दें"),("","ठीक करवाना है")])
            tokens=before.split()+fieldwords+after.split()
            tags=["O"]*len(before.split())+["F_"+field]*len(fieldwords)+["O"]*len(after.split())
        if "V" in tags and i%2==0:
            field=next((t[2:] for t in tags if t.startswith("F_")),None)
            if field in ("business_name","owner_name","address"):
                pieces=rng.choice(["Kestrel Birch Sample North Kiln Lantern Azure Arcade Example Field",
                                   "नमूना कल्पित चौक मार्ग उत्तर नगर धागा मंडल उद्योग"]).split()
                replacement=rng.choices(pieces,k=rng.randint(1,5))
                a=tags.index("V");b=len(tags)-tags[::-1].index("V")
                tokens[a:b]=replacement;tags[a:b]=["V"]*len(replacement)
        if rng.random()<.8:
            tail=rng.choice(polite).split()
            tokens.extend(tail);tags.extend(["O"]*len(tail))
        extra.append({"intent":"edit_field","tokens":tokens,"tags":tags})
    return bases+extra
