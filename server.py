"""Compatibility entry point for the existing launcher."""
import os
import shutil
import subprocess
from pathlib import Path
if __name__=="__main__":
    node=shutil.which("node") or str(Path(os.environ.get("LOCALAPPDATA",""))/"Programs/nodejs/node.exe")
    raise SystemExit(subprocess.call([node,str(Path(__file__).with_name("serve.mjs"))]))
