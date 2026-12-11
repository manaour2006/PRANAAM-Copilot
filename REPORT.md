# Accuracy upgrade and verification

## Built and tested

The intent model trained from random initialization on 22,000 synthetic examples across 11 intents (9,552 distinct token sequences). The generator varies request structure, misspellings, register and language. A separate training pass supplies 5,500 extra synthetic edit examples. It varies value length and the presence of a new value, with polite and temporal suffixes on both kinds of request.

The intent model and slot models run locally. The token tagger handles numeric invoice references. The categorical decoder uses field and choice surfaces collected from annotated training spans. A trained neural classifier determines whether an edit actually contains a value. A learned binary span scorer ranks contiguous candidates using boundary words, shape, field context, length and ordinary-word features. Email and phone candidates must match their expected formats. Candidate spans extend up to ten tokens. All inference runs in the shipped JavaScript bundle.

Ten automated workflow tests passed. These cover user/business scope, role enforcement, step-up, audit diffs, cancellation, stale/expired/replayed confirmations, network-free standalone execution, local HTTP behavior, score provenance, inert record text, and the new value/no-value behavior. The standalone test executes the embedded engine in a JS VM. A typed email/phone edit still requires explicit confirmation and step-up.

## Measured results

| Evaluation | Exact intent | Exact slot set | Exact new value on expected-or-predicted rows | Exact-value precision | Exact-value recall |
|---|---:|---:|---:|---:|---:|
| Original regression suite | 156/165 (94.5%) | 163/165 (98.8%) | 9/10 (90.0%) | 9/10 (90.0%) | 9/10 (90.0%) |
| Fresh multilingual suite | 92/99 (92.9%) | 99/99 (100.0%) | 9/9 (100.0%) | 9/9 (100.0%) | 9/9 (100.0%) |
| Fresh edit challenge | 59/60 (98.3%) | 57/60 (95.0%) | 42/45 (93.3%) | 42/43 (97.7%) | 42/45 (93.3%) |

The original build scored 90/165 for intent, 3/15 for finding payments and 3/11 for new values on the regression suite. The upgraded build scores 156/165, 14/15 and 9/10 respectively. The new-value denominator counts rows on which the slot was expected or predicted. It can change when a model produces fewer false positives.

### Intent accuracy by language and task

| Slice | Original regression suite | Fresh multilingual suite |
|---|---:|---:|
| intent/read_passport | 14/15 (93.3%) | 8/9 (88.9%) |
| language/en | 50/55 (90.9%) | 30/33 (90.9%) |
| language/hi | 51/55 (92.7%) | 31/33 (93.9%) |
| language/mix | 55/55 (100.0%) | 31/33 (93.9%) |
| intent/edit_field | 15/15 (100.0%) | 9/9 (100.0%) |
| intent/explain_invoice | 15/15 (100.0%) | 9/9 (100.0%) |
| intent/find_payments | 14/15 (93.3%) | 9/9 (100.0%) |
| intent/link_payment | 14/15 (93.3%) | 9/9 (100.0%) |
| intent/explain_score | 15/15 (100.0%) | 8/9 (88.9%) |
| intent/preview_lender_share | 13/15 (86.7%) | 8/9 (88.9%) |
| intent/activity_history | 13/15 (86.7%) | 8/9 (88.9%) |
| intent/confirm | 15/15 (100.0%) | 9/9 (100.0%) |
| intent/cancel | 14/15 (93.3%) | 7/9 (77.8%) |
| intent/out_of_scope | 14/15 (93.3%) | 8/9 (88.9%) |

### Evaluation design and remaining errors

The original suite was previously seen and is a regression measure. Four normalized utterances in it also occur in expanded synthetic training. The 99 fresh handwritten cases were authored after freezing intent weights. Each intent has three test cases in each language. None is an exact normalized match to training. After the first measurements we improved the value extractor using a separate 18-example development set. The final value challenge has 60 additional hand-written requests, 20 per language, including 45 with a new value and 15 with no value supplied. No challenge text matches training exactly. We evaluated the final value extractor once on that challenge before packaging, then repeated evaluation to verify the packaged build. These are internal synthetic benchmarks, not independent real-user traffic.

On the 60-request value challenge, the assistant missed two supplied values entirely and shortened one Hindi address. It emitted no values on the 15 field-only requests. The multilingual suite still contains failures, including two out of nine cancellations. The fixed Cancel control remains available. The original value result is exactly 90%, and some individual intents remain below 90% on small slices. Counts per slice, full confusion matrices and every failure are included in the three evaluation JSON files.

## Built but untested

Live browser interactions, responsive layout, real microphone capture, local read-aloud and integration with the friend's website were not tested in this upgrade. The distribution has a microphone adapter and no bundled acoustic recognizer.

## Simulated or outside this build

The sample business, invoices, deposits, score history, session identity, lender sharing and step-up code are synthetic. The offline browser store is editable by its local user. The local HTTP edition uses SQLite and server-owned session context. Live identity, finance feeds and real lender access require production adapters.
