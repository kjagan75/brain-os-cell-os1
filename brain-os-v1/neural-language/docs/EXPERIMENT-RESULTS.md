# NLE-1 — First Thirukkural 1 Probe

Status: implementation baseline; execute tests in Node.js 24 / CI before treating as validated.

## Hypothesis

A small EHN network can learn a direct association between an observed Tamil token and an explicitly paired English token through repeated temporal co-activation, then reproduce the association during frozen inference after SQLite restart.

## Protocol

1. Train only on eight unrelated Tamil–English vocabulary pairs: மரம்/tree, நீர்/water, வீடு/house, பூ/flower, நிலா/moon, சூரியன்/sun, பறவை/bird, மீன்/fish.
2. Do not include any Thirukkural 1 token or translation in training.
3. Probe the held-out input: அகர முதல எழுத்தெல்லாம் ஆதி பகவன் முதற்றே உலகு.
4. Record unknown tokens and any outputs. Do not inject a reference answer into the network.
5. Separately test a known training pair, frozen inference and SQLite restoration.

## Expected honest baseline

The current direct token-association model has no representation for unseen Kural tokens, so it should return no learned output for all seven tokens. This is a negative generalisation result and an explicit capability boundary, not a translation result.

## What this experiment establishes

If tests pass, it establishes that EHN-1's neuron/synapse primitives can support a separate language-domain associative-memory experiment with persisted learned token associations.

It does **not** establish semantic understanding, translation, compositional generalisation, autonomous vocabulary acquisition, grammar, or AGI. Training is supervised with aligned token pairs. Token boundaries are supplied by a generic Unicode tokenizer. The model has no subword morphology or sentence-level decoder.

## Next increment

Add a compositional subword/character representation learned from examples, then evaluate on held-out inflections and word forms. Only after that should the experiment attempt Kural 1 meaning composition. Keep the Kural reference translation outside training and score outputs independently.
