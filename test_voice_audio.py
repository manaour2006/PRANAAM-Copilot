import io
import unittest
import wave
import numpy as np
from whisper_worker import prepare

def wav(x,rate=48000):
    out=io.BytesIO()
    with wave.open(out,"wb") as w:
        w.setparams((1,2,rate,0,"NONE","not compressed"))
        w.writeframes((x*32767).astype("<i2").tobytes())
    return out.getvalue()

class AudioTests(unittest.TestCase):
    def test_resampling(self):
        sig=.25*np.sin(2*np.pi*440*np.arange(48000)/48000)
        audio=prepare(wav(sig))
        self.assertEqual(len(audio),16000)
        self.assertEqual(np.argmax(np.abs(np.fft.rfft(audio))),440)
    def test_invalid(self):
        for data in [b"x",wav(np.zeros(48000)),wav(np.zeros(100)),wav(np.zeros(16000*91),16000),wav(np.ones(48000)*.1)[:-19]]:
            with self.subTest(n=len(data)),self.assertRaises(ValueError):prepare(data)
if __name__=="__main__":unittest.main()
