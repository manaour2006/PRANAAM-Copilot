"""Bundle the same engine as the local HTTP host. No external resources."""
from pathlib import Path
ROOT=Path(__file__).parent
def read(name):return (ROOT/name).read_text(encoding="utf-8-sig")
def inline(name):
 return "\n".join(line.removeprefix("export ") for line in read(name).splitlines() if not line.startswith("import "))
def build():
 core="\n".join(inline("static/"+f) for f in ["nlu.mjs","tools.mjs","assistant.mjs","speech-model.mjs","speech.mjs"])
 widget=inline("static/widget.js")
 a=widget.index("    const response = await fetch")
 b=widget.index("\n  }",a)
 widget=widget[:a]+"""    const result=assistant.handle(path,body);
    try{localStorage.setItem("cb-enterprise-synthetic-v1",JSON.stringify(record));}catch{}
    return result;"""+widget[b:]
 startup="""
const transcribeSpeech=()=>{throw Error("Open the local server edition for dictation.");};
let record=seed("demo-owner","demo-business");
try {const saved=JSON.parse(localStorage.getItem("cb-enterprise-synthetic-v1"));if(saved?.business_id===record.business_id)record=saved;}catch{}
const assistant=new Assistant(new Tools(new MemoryRepository(record)),{user_id:"demo-owner",business_id:"demo-business",role:"owner"},model);
"""
 html=read("static/index.html").replace('<link rel="stylesheet" href="/widget.css">','<style>'+read("static/widget.css")+'</style>').replace('<script type="module" src="/widget.js"></script>','')
 html=html.replace('</body>','<script>const model='+read("checkpoint.json")+';\n'+core+startup+widget+'</script></body>')
 (ROOT/"CredBridge-Offline.html").write_text(html,encoding="utf-8")
if __name__=="__main__":build()
