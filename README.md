# Voice edition

For natural-language microphone dictation use the server edition. [Whisper setup and verification](WHISPER.md).

# CredBridge / Pramaan Copilot

## Run the synthetic demo

Open **CredBridge-Offline.html** for the standalone dashboard. This build embeds its checkpoint, scripts and styles. It needs no server, keys or network. Select **Copilot** at the bottom right. Try “change my mail to demo@example.test”, inspect the before/after card, enter the public demo code **482916** and select **Save change**. Then ask “what is my email”. You can also try “find matching payments”, choose a reference and review the link. The demo includes invoice 104, two matching deposits and two synthetic score snapshots.

The local API edition needs **Node.js 22.22 or compatible with node:sqlite**. From the project directory, run:

```sh
node serve.mjs
```

Open http://127.0.0.1:8787. The existing Windows launcher uses Python to locate Node. The local API edition stores synthetic session state in demo.sqlite beside the code. The HTTP service binds only to loopback. A new browser cookie starts a new synthetic owner and business. The standalone edition uses a dedicated browser-storage key. Previous demo data is outside this synthetic dataset.

## Architecture

| Component | Responsibility |
|---|---|
| generate.py and families.py | Seeded synthetic generator with annotated tokens, multilingual templates, field synonyms, synthetic values, misspellings and ordinal choices. |
| model.py | NumPy training from random weights for intent, token tags, and value presence. The neural classifiers use character 2–4 grams, word features, learned 24-dimensional embeddings, normalized sum pooling and a softmax output trained with SGD. The token tagger includes neighboring words and shape features. |
| checkpoint.json and static/nlu.mjs | Exported model parameters and local JavaScript inference. The intent acceptance threshold is 0.64. The independent per-token slot threshold is 0.50. Field and ordinal vocabularies are learned from annotated training spans. The tagger identifies invoice references. The value-presence model gates a learned candidate-span scorer in span.py. |
| static/assistant.mjs | Dialogue states are idle, field, value, choice and review. Holds incomplete edits, renders tool results and handles correction, cancellation and confirmation prompts. A low-confidence utterance receives clarification. Explicit value submission treats the complete input as literal data for the requested field. |
| static/tools.mjs | The eight scoped tools, validation, proposal tokens, immutable read copies, comparison of current state at confirmation, step-up interface and audit event creation. |
| host.mjs, serve.mjs, server.py | Same-origin local API with context assigned by server session. SQLite transaction commits state and audit together. Update and delete triggers protect the audit table from ordinary SQL writes. |
| static/widget.js, widget.css and index.html | Existing collapsible dashboard assistant with readable evidence rows, action cards, text input and voice controls. Business text is rendered using DOM textContent. |
| build_offline.py | Bundles the same learned models, assistant and tools with browser storage instead of SQLite. |
| heldout.txt, evaluate.mjs, evaluation.json | Hand-written annotated evaluation cases, evaluation script, and measured results including individual failures and a confusion matrix. |

The runtime has no calls to hosted AI, telemetry or external data APIs. Only the optional HTTP edition makes local requests. Read-aloud selects a locally installed system voice. The hosted Mic uses local Whisper. See WHISPER.md for setup and voice evaluation.

## Training, packaging and evaluation

Training requires Python and NumPy. The tested version was NumPy 2.5.5. With the tools installed locally:

```sh
python -X utf8 model.py
python -X utf8 build_offline.py
node evaluate.mjs
node evaluate.mjs --fresh
node evaluate.mjs --value-challenge
python -X utf8 check_overlap.py
node --test tools.test.mjs dialogue.test.mjs host.test.mjs offline.test.mjs
```

Training reads the generator only. To inspect its rows use `python -X utf8 generate.py`. Each row contains tokens, slot labels and an intent. To add training coverage, edit the training templates and generate a separate development set for tuning. heldout.txt is now a regression benchmark. fresh.txt evaluates intent generalization; value-challenge.txt evaluates extraction. dev-values.txt is development data, excluded from reported test metrics. See REPORT.md for timing, overlap and limitations.

The evaluation treats clarification as an incorrect exact intent prediction, including on out-of-scope rows. Rejection counts both an explicit out-of-scope prediction and low-confidence clarification on a true out-of-scope input. The slot metric requires exact slot names and values, including absence of spurious slots. A second metric restricts the denominator to the 49 utterances containing annotated slots. Slot-value counts use the union of predicted and expected keys. See REPORT.md for the interpretation.

## Backend boundaries and integration

The widget accepts `api`, `getInvoiceId`, `onState`, `speechLanguage` and `createLocalRecognizer`. Mount it once with `mountCopilot(container, options)`. Its API uses GET /api/copilot/state, POST /api/copilot/message and POST /api/copilot/confirm. A message can return text, rows, suggestions, a value prompt, a disclosure control or a proposed action. The confirmation payload carries a proposal token and, where required, a step-up code. Saying “yes” surfaces the existing confirmation card. Only the confirm endpoint applies a change.

A proposal belongs to one scoped record, expires after three minutes and is consumed or canceled. Revisions generate a new action ID. Email, phone and the simulated lender share require step-up. Replace the callback passed to Tools with your own local verifier. The public demo code is a fixture. A business owner can edit five fields. Candidate payments must match the outstanding amount at proposal and confirmation. Score explanations compare stored factors and snapshot IDs. The model never supplies numeric financial facts.

To connect a real backend, replace the demo session identity with authenticated context and adapt the repository/transaction boundary to its data source. Tools call the repository's load(context, write) interface, and the host commits the resulting record and audit events together. The standalone edition is a user-editable local simulation. Its browser storage cannot provide production access control or tamper-resistant audit records.


## Verified local dictation

From this checkout on Windows, run **Start Whisper Copilot.cmd**, open the loopback URL, select **Copilot**, then **Mic**. Stop recording. Copilot submits the spoken command and previews profile edits for confirmation. Dictation processes audio in memory. Select **Save change** to apply a proposed edit. For a fresh installation, follow the PowerShell environment and checkpoint commands in [WHISPER.md](WHISPER.md).

On the RTX 3050 Laptop GPU, the Edge virtual microphone check took 2.531 seconds to load multilingual small and 1.328 seconds to transcribe the English sentence. The supplied Hindi and Hinglish fixtures had high error rates. Human speech accuracy and physical microphone reliability remain unmeasured. The standalone HTML supports typed chat and directs microphone dictation to the hosted edition.
