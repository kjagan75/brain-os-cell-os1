# Context-Indexed Fast Memory — Results

## Status
Implementation added. Awaiting integrated 20-seed CI validation. No performance claim until the run passes.

The benchmark tests B→A→B→C recurrence under one fixed sensor mapping and three distinct dynamics regimes. The slow A model is immutable. A bounded bank stores a base A predictor plus at most two fast residual contexts. Context selection is driven by observed one-step prediction errors; the learner receives no regime labels. Held-out A/B/C streams are evaluation-only.

See CONTEXT-MEMORY-TEST.md for protocol and leakage controls.
