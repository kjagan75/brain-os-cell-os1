# EHN Neural Language Experiment (NLE-1)

A clean, isolated language-learning experiment built on the existing EHN-1 `HybridNeuronNetwork` and `PlasticSynapse` primitives. It does not import, call, or reuse the legacy Thirukkural engine.

## Purpose

Establish a falsifiable first baseline: can an EHN network learn a supervised Tamil-token → English-token association from repeated paired experience, express it on a frozen probe, and retain it after a SQLite restart?

This is deliberately **not** claimed to be translation, semantic understanding, or autonomous language acquisition. It tests a small neural associative-memory mechanism. The first Thirukkural 1 probe is held out from training; the expected honest outcome is that the current baseline cannot translate those unseen words.

## Run (Node.js 24)

From the repository root:

```powershell
node --test brain-os-v1/neural-language/test/*.test.mjs
node brain-os-v1/neural-language/src/run-kural-1.mjs
```

Optional persistent database:

```powershell
$env:BRAIN_OS_NLE_DB = ".\brain-os-nle.sqlite"
node brain-os-v1/neural-language/src/run-kural-1.mjs
```

## Mechanism

- Each observed Tamil token and English token becomes a neuron.
- A supervised paired example activates the Tamil source neuron, followed by an English teaching spike.
- Existing EHN STDP-inspired synapses strengthen the temporally associated connection.
- Inference activates source token neurons and reads English output spikes with learning disabled.
- EHN-1 SQLite snapshots persist neuron state, synaptic weights and experience events.

Tokenisation is Unicode NFC normalisation plus whitespace/punctuation splitting. No dictionary, translation table, grammar rules, pretrained parameters, LLM or legacy engine is used.

## First Kural evaluation

Kural 1 is presented as an unseen input after training on unrelated vocabulary pairs. The baseline should report unknown source tokens and no learned translation. This is a useful negative control, not a failed promise: it establishes the gap that the next learning increment must address.

## Limitations

The training pairs are explicitly aligned supervision. The model currently learns direct token associations only; it has no morphology, compositional semantics, word order model, grammar, or sentence generation. The network's output is not evidence of understanding. A later increment must add a testable compositional representation and evaluate it against held-out data without inserting the answer.
