# EHN-3.3.2 — Matched Development Scenario Comparison

Status: implementation added; results pending CI execution. Development-only; not an acceptance study.

## Purpose

Compare the frozen EHN-1 reference, preserved EHN-3.3 v0.1, and EHN-3.3.1 separate-pathway candidate on identical deterministic input frames. This is a diagnostic comparison, not a model-selection or held-out evaluation.

## Protocol

- 20 deterministic development seeds (1–20).
- Four afferent channels, equal normalized weights, fixed EHN-1 core parameters.
- 1,200 ticks per seed and scenario.
- Each seed/scenario input sequence is generated once and supplied unchanged to all three variants.
- EHN-1 receives the same normalized weighted aggregate current, scaled by the same input scale used by the wrappers.
- Candidate parameters are the current documented provisional defaults; this run performs no parameter search or tuning.
- EHN-1 source and all historical experiments remain read-only.

## Scenarios

1. **Single-channel:** brief meaningful single-channel pulses plus a separate sustained single-channel noise interval.
2. **Coordinated/common-mode:** coordinated multi-channel pulses plus a separate common-mode noise interval.
3. **Repeated pattern/noise:** ordered channel sequence repeated at fixed intervals versus irregular single-channel bursts.
4. **Post-stimulation recovery:** sustained high common input followed by weak coordinated probe pulses.

These synthetic labels are operational task labels only. They do not establish semantic meaning. In particular, identical input histories cannot be classified differently without additional context or teaching.

## Metrics

- Event recall: fraction of labelled event onsets followed by at least one spike in the next three ticks (including onset).
- False-positive tick rate: spike fraction on labelled negative ticks, excluding labelled signal windows, recovery probes and the sustained-stimulation phase.
- Mean detection latency: first spike offset for detected events only; missed events are not assigned a latency.
- Firing rate: diagnostic only, never a standalone success criterion.
- CPU time: elapsed wall-clock time per model/seed/scenario run; environment-dependent.
- Heap delta: process heap before/after a run; descriptive and noisy, not a reliable allocation measurement.
- EHN-3.3.1 pathway score means: single, multi, temporal, common-mode diagnostic and combined gate.

## Interpretation and limitations

- Common-mode score is diagnostic only and does not veto or certify noise.
- Multi-channel participation does not imply statistical independence.
- Repetition and temporal onset can also occur in noise.
- The current benchmark uses synthetic, hand-labelled scenarios and a fixed single-neuron core.
- No confidence-interval-based acceptance decision, held-out access, parameter tuning, merge or promotion is part of this increment.
- A successful workflow proves reproducible execution and test integration, not scientific efficacy.

## Reproduction

From `brain-os-v1/ehn-3`:

```bash
npm run experiment:ehn332
```

The runner is `src/run-ehn332-comparison.mjs`.
