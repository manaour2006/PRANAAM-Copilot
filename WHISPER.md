# Hosted Whisper voice edition

## Launch

Use the local server edition for natural dictation. Python 3.11+ (tested environment 3.12.3), NumPy, SciPy, PyTorch, the official openai-whisper package, and Node 22.22+ with node:sqlite are required. In PowerShell from the extracted project folder:

```powershell
python -m venv .voice-env
.\.voice-env\Scripts\python -m pip install -r whisper-requirements.txt
$env:WHISPER_PYTHON = (Resolve-Path .\.voice-env\Scripts\python.exe).Path
$env:WHISPER_DIR = Join-Path (Get-Location) 'models'
$env:WHISPER_MODEL = 'small'
& $env:WHISPER_PYTHON provision_whisper.py
node serve.mjs
```

Open the localhost URL printed by the server, open Copilot and press Mic. Allow microphone access, speak a sentence and stop. Copilot submits the transcript automatically. Review proposed edits and select Save change. The standalone file edition supports offline typed chat; it cannot securely establish a server session for Whisper through a file URL. The legacy Record example control still records local command exemplars for compatibility. Main Mic dictation uses Whisper and ignores enrollment templates.

## Architecture and model selection

The previous browser-only recognizer converted a clip into a short feature vector and matched one of seven prototypes. The widget, input meter, enrollment controls, styles, manual stop, review and Send remain available. The hosted Mic captures PCM and encodes mono 16-bit WAV at the audio context's actual sample rate. This format avoids external codecs. A quiet-period heuristic combines energy and zero-crossing frequency; it is not a trained VAD. Manual stop is available and the default endpointing pause is five seconds after detected speech. The UI displays errors through the existing status text.

The Node route POST /api/copilot/voice/transcribe validates an existing server-side session, origin when present, MIME, WAV signature, limits, rate and language. A private child process receives bytes over local pipes. Python validates channels, sample width, duration and sample rate; trims leading/trailing silence with padding; resamples with scipy.signal.resample_poly to 16 kHz; and applies bounded gain. One reusable model transcribes with task=transcribe. No domain rewriting, translation or action execution is applied. The transcript enters chat as a voice message. Identifiers, amounts and mixed scripts still need review.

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

Audio remains in browser memory and is sent to the same origin. The worker uses RAM and creates no recording file. No transcript or audio is added to the voice audit logs or SQLite. Closing the panel aborts an active browser request. Server work already started is bounded by the inference timeout. Only timing metrics are logged by the inference code. Service/session state differs from chat submission: the widget sends recognized text to the existing chat workflow, which can store proposed field values and audit events.

One active upload/inference per server; busy requests receive 429. Per-session limit is eight requests per minute. Uploads are bounded to 90 seconds of 96 kHz mono PCM, 30 seconds transfer time, and a 120-second worker deadline including cold start. A timeout discards the worker. Benchmark before increasing concurrency, especially on shared GPU hardware. This is recorded transcription, without streaming partial words.

## Evaluation

Run `python -m unittest test_voice_audio` and `node --test voice.test.mjs tools.test.mjs dialogue.test.mjs host.test.mjs offline.test.mjs`. For human quality measurements supply a local JSON-lines manifest and consented PCM16 mono WAVs, then run `python evaluate_whisper.py manifest.jsonl`. Example manifest entry:

```json
{"source":"human","consent":true,"language":"Hinglish","wav":"sample.wav","reference":"Invoice ABC102 ka status batao","identifiers":["ABC102"]}
```

Capture failures can be marked with capture_failed=true. Label synthetic recordings with source=synthetic. Results are grouped by source and language. WER uses case-folded whitespace tokens; CER includes script, case and punctuation. Identifier matching is case-sensitive and bounded. Include English, Indian English, Hindi and mixed speech; evaluate names, invoice/transaction IDs, dates, currency, GST, UPI, MSME, business passport and registration, accounts payable/receivable, outstanding balance, financial statements, revenue, cash flow, credibility score and creditworthiness. Hinglish spelling/script is ambiguous from audio alone. Review alternates separately when interpreting a literal CER score.

## This Windows checkout

From the cloned repository, the following PowerShell commands use the workspace runtime and verified models. The launcher also discovers these directories. The local environment inherits the installed CUDA-enabled PyTorch 2.5.1+cu121 and SciPy from Python 3.12.3.

```powershell
$env:WHISPER_PYTHON = (Resolve-Path ..\work\whisper-run\Scripts\python.exe).Path
$env:WHISPER_DIR = (Resolve-Path ..\work\whisper-models).Path
$env:WHISPER_MODEL = 'small'
& $env:WHISPER_PYTHON -m unittest test_voice_audio
node --test
node verify_voice_flow.mjs
& $env:WHISPER_PYTHON evaluate_whisper.py voice-fixtures/manifest.jsonl
node serve.mjs
```

To recreate this environment on a machine with compatible PyTorch already installed, run `python -m venv --system-site-packages ..\work\whisper-run` and install `-r whisper-requirements.txt` with that environment's Python. Provision each desired model with the setup command above. Model files live outside the source archive.

## Changes in this checkout

| File | Purpose |
|---|---|
| .gitignore | Keep local weights and virtual environments out of Git. |
| Start Whisper Copilot.cmd | Discover this workspace's Python and checkpoints. |
| static/speech.mjs | Handle already-muted or ended tracks and detach audio callbacks during cleanup. |
| host.mjs | Match the full demo cookie name and value consistently with the voice endpoint. |
| voice-endpoint.mjs | Return an upload timeout response and clear pending inference state on its deadline. |
| whisper_worker.py | Expose only known recording errors to clients. |
| voice.test.mjs | Exercise busy, oversized, rate-limited, late-permission and canceled requests. |
| verify_browser_voice.mjs | Exercise Edge with a WAV-backed virtual microphone and observe the actual HTTP requests. |
| verify_voice_flow.mjs | Verify response metadata and compare stored sessions and audit rows before and after transcription. |
| CredBridge-Offline.html | Rebuild the standalone dashboard with the updated capture code. |
| README.md and WHISPER.md | Document local setup, measurements and verification coverage. |

To repeat the browser test with Microsoft Edge installed, run `npm install --no-save --package-lock=false playwright-core` and `node verify_browser_voice.mjs` in the configured shell. The test opens an isolated headless browser and uses the English fixture as its microphone.

## Verification on 12 December 2026

Windows, Node 24.13.0, Python 3.12.3, official Whisper 20250625, CUDA PyTorch 2.5.1+cu121, RTX 3050 Laptop GPU (6 GB). Both official checkpoints matched SHA-256. The small checkpoint is 483,617,219 bytes and tiny is 75,572,083 bytes. The following measurements used multilingual small. One worker loaded the model in 2.657 s and processed all seven fixtures. Import and HTTP time are outside that load measurement.

| Supplied synthetic group | WAVs | WER | CER | Exact identifiers | Empty | Mean processing time |
|---|---:|---:|---:|---:|---:|---:|
| English | 5 | 20.8% | 3.0% | 0/2 | 0/5 | 0.862 s |
| Hindi | 1 | 100% | 95.8% | No identifiers | 0/1 | 0.422 s |
| Hinglish | 1 | 100% | 88.9% | 0/1 | 0/1 | 16.890 s |

These are single-run, automatic-language measurements from the supplied manifest. The Hindi and Hinglish references failed. In a diagnostic run, Whisper selected Italian and Armenian respectively. Forcing Hindi on the Hindi fixture yielded Devanagari with substantial word errors. A trial restricting automatic detection to English and Hindi also failed on this fixture and was reverted. Human accuracy and physical microphone capture failure rate remain unmeasured. The seven prerecorded files have no capture-attempt denominator.

All 14 Node tests and both Python tests passed. An incomplete localhost upload received HTTP 408 after the 30-second deadline. The real endpoint integration returned the complete Sunrise Fabrics sentence, English language and a 1.437 s inference time. A second session received HTTP 429 during that request. Session records and audit rows matched their pre-transcription snapshots.

In the previous manual-Send version, Edge 158.0.4370.61 captured the English fixture through a virtual microphone. Mic, Stop, the real HTTP route, editable draft and manual Send passed. The model loaded in 2.531 s and inference took 1.328 s. No message or confirmation request preceded Send. A prior browser run alongside a separate GPU evaluator exhausted available resources and returned 503. Run GPU benchmarks and browser checks sequentially on this machine. Physical microphone permission, ambient noise and human dictation still require field testing.

A separate synthetic Hindi check used Piper's hi_IN-pratham-medium voice. Whisper detected Hindi and returned the full sentence with spelling errors. The reference was “आज मुझे अपने व्यापार की जानकारी चाहिए।” and the output was “आज मुछे अपने व्यापार की जानकारी चाहीे”. Automatic detection and inference took 2.234 s, with a separate 2.594 s model load. The seven-word reference had two word errors, one nonempty transcript, and no identifiers. The supplemental WAV and reference are in voice-fixtures/hindi-pratham.wav and voice-fixtures/supplemental.jsonl for independent evaluation.
On that supplemental file WER was 28.6% and CER was 10.5% (4/38 characters).
