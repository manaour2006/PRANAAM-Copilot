"""Provision only. Downloads official weights into a configurable local cache."""
import hashlib
import os
from pathlib import Path
import urllib.request
import whisper
from whisper_worker import MODELS

if __name__=="__main__":
    name=os.environ.get("WHISPER_MODEL","small")
    if name not in MODELS:raise SystemExit("Unsupported model")
    root=Path(os.environ.get("WHISPER_DIR",str(Path.home()/".cache/whisper")))
    root.mkdir(parents=True,exist_ok=True)
    url=whisper._MODELS[name]
    path=root/url.split("/")[-1]
    def valid(p):
        if not p.exists():return False
        with p.open("rb") as f:return hashlib.file_digest(f,"sha256").hexdigest()==url.split("/")[-2]
    if not valid(path):
        tmp=path.with_suffix(".partial")
        urllib.request.urlretrieve(url,tmp)
        if not valid(tmp):raise RuntimeError("Weight verification failed")
        tmp.replace(path)
    print(f"Verified {name} checkpoint.")
