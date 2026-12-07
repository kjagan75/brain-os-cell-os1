# Tamil language data and model resource policy

This file records candidate external resources. It does not mean any external corpus or model has been imported into BRAIN-OS.

## Primary design choice

The BRAIN-OS language core remains model-independent. The current implementation is a CPU-first, deterministic lexical/morphological/grammar prototype. A neural translator may be connected later as a replaceable specialist adapter, but it must not become the source of truth for lexical evidence or BRAIN-OS reasoning.

## Candidate resource: AI4Bharat IndicTrans2

- Repository: https://github.com/AI4Bharat/IndicTrans2
- Tamil (tam_Taml) and English (eng_Latn) are listed among supported languages.
- The repository states that model checkpoints are MIT-licensed.
- The README lists IN22-Gen and IN22-Conv evaluation sets under CC-BY-4.0.
- The README describes several packaged corpora as CC0, while explicitly noting that AI4Bharat does not own the underlying source texts. CC0 packaging therefore must not be interpreted as a blanket clearance of every underlying source work.
- The model is a transformer-based neural machine translation system. It is an optional comparison/adapter candidate, not part of the current rule-based engine and not evidence that BRAIN-OS itself has learned Tamil.

Use conditions:
1. Review the current licence and model-card terms for the exact checkpoint and tokenizer before integration.
2. Record model version, checksum, licence, runtime dependencies and hardware requirements.
3. Keep the model disabled by default in core-only tests.
4. Label outputs with method: external-neural-adapter and retain model provenance.
5. Never mix model output into the deterministic rule-engine test results.
6. Verify benchmark and corpus licences at the individual dataset/subset level before redistribution or training.

## Corpus ingestion policy

- Prefer independently licensed, human-reviewed Tamil-English sentence pairs.
- Preserve source identifiers, licence, attribution, domain and split.
- Keep train/dev/test partitions separate; never tune rules on the held-out test set.
- Avoid duplicate leakage across splits.
- Do not use copyrighted modern translations of Thirukkural without explicit permission.
- For classical Tamil, record edition, publication date, rights status and variant readings independently of modern Tamil resources.

## Evaluation

Use separate tracks:
- Rule engine: deterministic tests, morphology/grammar coverage and unsupported-input detection.
- Optional neural adapter: benchmark against the same held-out references, with model and decoding provenance.
- Human review: native Tamil speaker assessment of semantic preservation, ambiguity, register, cultural meaning and English fluency.

A benchmark score from a neural model must never be reported as a score achieved by the independent BRAIN-OS rule engine.
