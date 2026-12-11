"""Self-hosted Whisper worker. Audio stays in process memory."""
import base64
import json
import math
import os
import sys
import time
from pathlib import Path
import numpy as np
from scipy.signal import resample_poly

MAX_SECONDS = 90
MODELS = {"tiny", "base", "small", "medium", "large", "large-v3"}


class RecordingError(ValueError):
    """A recording error safe to display in the composer."""


def prepare(data):
    import io
    import wave
    if len(data)<44 or data[:4]!=b"RIFF" or int.from_bytes(data[4:8],"little")+8!=len(data):
        raise RecordingError("Invalid WAV length.")
    try:
        with wave.open(io.BytesIO(data)) as wav:
            rate = wav.getframerate()
            frames = wav.getnframes()
            if wav.getnchannels() != 1 or wav.getsampwidth() != 2 or not 8000 <= rate <= 96000:
                raise RecordingError("Expected mono PCM16 WAV.")
            if not rate // 5 <= frames <= rate * MAX_SECONDS:
                raise RecordingError("Recording duration outside supported range.")
            raw = wav.readframes(frames)
            if len(raw) != frames * 2:
                raise RecordingError("Incomplete recording.")
    except (EOFError, wave.Error):
        raise RecordingError("Invalid WAV recording.") from None
    audio = np.frombuffer(raw, dtype="<i2").astype(np.float32) / 32768
    window = rate // 50
    rms = np.sqrt(np.mean(audio[:len(audio)//window*window].reshape(-1,window)**2,axis=1))
    active = np.flatnonzero(rms > max(.001, float(rms.max())*.015))
    if len(active)<5:
        raise RecordingError("No usable speech signal.")
    audio = audio[max(0,active[0]*window-rate//4):min(len(audio),(active[-1]+1)*window+rate//4)]
    divisor=math.gcd(rate,16000)
    audio=resample_poly(audio,16000//divisor,rate//divisor)
    return np.ascontiguousarray(audio * min(3, .92/max(.001,float(np.abs(audio).max()))),dtype=np.float32)


class Transcriber:
    def __init__(self):
        self.model = None

    def load(self):
        import torch
        import whisper
        name=os.environ.get("WHISPER_MODEL","small")
        if name not in MODELS:
            raise RuntimeError("Unsupported model")
        root=Path(os.environ.get("WHISPER_DIR",str(Path.home()/".cache/whisper")))
        device=os.environ.get("WHISPER_DEVICE") or ("cuda" if torch.cuda.is_available() else "cpu")
        if device=="cpu":torch.set_num_threads(min(4,os.cpu_count() or 1))
        start=time.monotonic()
        path=root/Path(whisper._MODELS[name]).name
        self.model=whisper.load_model(str(path),device=device)
        print(json.dumps({"event":"model_ready","loadMs":round((time.monotonic()-start)*1000)}),file=sys.stderr,flush=True)

    def run(self, data, language=None):
        audio=prepare(data)
        if self.model is None:
            self.load()
        lang=language or os.environ.get("WHISPER_LANGUAGE","auto")
        if lang not in {"auto","hi","en"}:
            raise RecordingError("Unsupported language setting.")
        start=time.monotonic()
        result=self.model.transcribe(audio,task="transcribe",language=None if lang=="auto" else lang,
                fp16=self.model.device.type=="cuda",condition_on_previous_text=False,verbose=None)
        text=result.get("text","").strip()
        if not text:
            raise RecordingError("No speech transcribed.")
        duration=round((time.monotonic()-start)*1000)
        print(json.dumps({"event":"inference","processingTimeMs":duration}),file=sys.stderr,flush=True)
        return dict(success=True,text=text,language=result.get("language"),processingTimeMs=duration)


if __name__=="__main__":
    engine=Transcriber()
    for line in sys.stdin.buffer:
        try:
            payload=json.loads(line)
            response=engine.run(base64.b64decode(payload["audio"],validate=True),payload.get("language"))
        except RecordingError as error:
            response=dict(success=False,error=str(error),status=422)
        except Exception:
            response=dict(success=False,error="Local speech service unavailable. Check runtime and model installation.",status=503)
        print(json.dumps(response),flush=True)
