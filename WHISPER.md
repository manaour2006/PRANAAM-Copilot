# Hosted Whisper voice edition

## Launch

Use the local server edition for natural dictation. Python 3.11+ (tested environment 3.13), NumPy, SciPy, PyTorch, the official openai-whisper package, and Node 22.22+ with node:sqlite are required. In PowerShell from the extracted project folder:

```powershell
python -m venv .voice-env
.\.voice-env\Scripts\python -m pip install -r whisper-requirements.txt
$env:WHISPER_PYTHON = (Resolve-Path .\.voice-env\Scripts\python.exe).Path
$env:WHISPER_DIR = Join-Path (Get-Location) 'models'
$env:WHISPER_MODEL = 'small'
& $env:WHISPER_PYTHON provision_whisper.py
node serve.mjs
```

Open the localhost URL printed by the server, open Copilot and press Mic. Allow microphone access, speak a sentence and stop. Review the text, then press Send. The standalone file edition supports offline typed chat; it cannot securely establish a server session for Whisper through a file URL. The legacy Record example control still records local command exemplars for compatibility. Main Mic dictation uses Whisper and ignores enrollment templates.

## Architecture and model selection

The previous browser-only recognizer converted a clip into a short feature vector and matched one of seven prototypes. The widget, input meter, enrollment controls, styles, manual stop, review and Send remain available. The hosted Mic captures PCM and encodes mono 16-bit WAV at the audio context's actual sample rate. This format avoids external codecs. A quiet-period heuristic combines energy and zero-crossing frequency; it is not a trained VAD. Manual stop is available and the default endpointing pause is five seconds after detected speech. The UI displays errors through the existing status text.

The Node route POST /api/copilot/voice/transcribe validates an existing server-side session, origin when present, MIME, WAV signature, limits, rate and language. A private child process receives bytes over local pipes. Python validates channels, sample width, duration and sample rate; trims leading/trailing silence with padding; resamples with scipy.signal.resample_poly to 16 kHz; and applies bounded gain. One reusable model transcribes with task=transcribe. No domain rewriting, translation or action execution is applied. A transcript is a draft. Identifiers, amounts and mixed scripts still need review.

Choose multilingual small as an initial quality/cost candidate. Tiny and base reduce memory and computation for CPU smoke tests. Medium and large increase compute and memory and require deployment benchmarks. Upstream approximate GPU memory requirements are 1 GB for tiny/base, 2 GB for small, 5 GB for medium, and 10 GB for large. Allow additional process and OS headroom. CPU latency depends on hardware and duration. Faster-whisper is an optional future CPU INT8/GPU optimization that requires converted weights and separate parity/latency evaluation. This release uses official OpenAI Whisper.

Sources: [OpenAI Whisper model table](https://github.com/openai/whisper#available-models-and-languages) and [faster-whisper](https://github.com/SYSTRAN/faster-whisper).

## Configuration

| Option | Meaning |
|---|---|
| WHISPER_MODEL | tiny, base, small (default), medium, large or large-v3 |
| WHISPER_DIR | Local verified checkpoint folder; default user .cache/whisper |
| WHISPER_DEVICE | cpu or cuda; auto-detects when unset |
| WHISPER_PYTHON | Path to worker Python; defaults to python on PATH |
| WHISPER_LANGUAGE | auto, hi or en. Per-request X-Speech-Language accepts the same settings. |
| microphoneOptions | Widget option with deviceId, maxSeconds (default 60, bound 1–90), pauseSeconds (minimum 3) |

The default session is a synthetic demo identity, issued by the loopback dashboard. For production connect the route to the application's authenticated session and business roles, serve over HTTPS, set secure session cookies and deploy infrastructure-level request limits. Do not publish the demo session issuer as an identity provider.

## Privacy and capacity

Audio remains in browser memory and is sent to the same origin. The worker uses RAM and creates no recording file. No transcript or audio is added to the voice audit logs or SQLite. Closing the panel aborts an active browser request. Server work already started is bounded by the inference timeout. Only timing metrics are logged by the inference code. Service/session state differs from chat submission: pressing Send passes user-reviewed text to the existing chat workflow.

One active upload/inference per server; busy requests receive 429. Per-session limit is eight requests per minute. Uploads are bounded to 90 seconds of 96 kHz mono PCM, 30 seconds transfer time, and a 120-second worker deadline including cold start. A timeout discards the worker. Benchmark before increasing concurrency, especially on shared GPU hardware. This is recorded transcription, without streaming partial words.

## Evaluation

Run `python -m unittest test_voice_audio` and `node --test voice.test.mjs tools.test.mjs dialogue.test.mjs host.test.mjs offline.test.mjs`. For human quality measurements supply a local JSON-lines manifest and consented PCM16 mono WAVs, then run `python evaluate_whisper.py manifest.jsonl`. Example manifest entry:

```json
{"source":"human","consent":true,"language":"Hinglish","wav":"sample.wav","reference":"Invoice ABC102 ka status batao","identifiers":["ABC102"]}
```

Capture failures can be marked with capture_failed=true. Label synthetic recordings with source=synthetic. Results are grouped by source and language. WER uses case-folded whitespace tokens; CER includes script, case and punctuation. Identifier matching is case-sensitive and bounded. Include English, Indian English, Hindi and mixed speech; evaluate names, invoice/transaction IDs, dates, currency, GST, UPI, MSME, business passport and registration, accounts payable/receivable, outstanding balance, financial statements, revenue, cash flow, credibility score and creditworthiness. Hinglish spelling/script is ambiguous from audio alone. Review alternates separately when interpreting a literal CER score.

## Changed files

Capture, chat integration, server routing and offline packaging: static/speech.mjs, static/widget.js, host.mjs, build_offline.py and rebuilt CredBridge-Offline.html. New implementation: static/whisper.mjs, voice-endpoint.mjs, whisper_worker.py. Provisioning, tests, metrics and docs: provision_whisper.py, whisper-requirements.txt, voice.test.mjs, test_voice_audio.py, evaluate_whisper.py, WHISPER.md and README.md. See verification notes for executed checks and remaining acceptance items.
