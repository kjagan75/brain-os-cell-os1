# Sprint 1.1.9 — C.6 Autonomous Active Perception and Self-Directed Learning

## Why C.6 follows C.5

C.5 demonstrated a bounded end-to-end loop: numeric sensor experience formed stable clusters, intervention outcomes revealed anonymous action effects and prerequisites, and a frozen planner transferred the discovered composition to 80 held-out generated tasks.

The main remaining weakness is that exploration was scheduled by the experiment harness. The action vocabulary and finite latent archetype family were also supplied by the benchmark. C.6 asks whether BRAIN-OS can decide what to observe and which experiment to perform next, including when it encounters genuinely novel patterns.

C.6 is a research stage, not a claim that the system already has open-world intelligence or AGI.

## Design constraints

- No pretrained LLM or external embedding model in the core learning path.
- Keep the C.5 representation, causal learner and planner immutable as the baseline; implement C.6 as a separate experiment track.
- Learner-facing APIs must not expose latent class IDs, hidden rules, target markers, goal-relevance labels or evaluator scores.
- Novelty and uncertainty must be estimated from the learner's own experience and calibrated on untouched seeds.
- Compare active exploration against random exploration under identical interaction and compute budgets.
- Preserve abstention: when evidence is insufficient, the system must ask for more observations or report uncertainty rather than invent a rule.
- Report CPU time, memory, model size and evidence size on a reproducible CPU-only configuration.

## Work breakdown

### C.6.1 — Open-set novelty detection
- Generate previously unseen sensor families, continuous variations and distractors.
- Detect observations outside the frozen representation's supported regions.
- Distinguish known variation, uncertain observations and novel candidates.
- Test false-novelty and missed-novelty rates on held-out families.
- Keep evaluator labels out of the learner and threshold selection.

Gate: calibrated novelty detection on untouched families with a fixed operating threshold and explicit abstention.

### C.6.2 — Information-gain-driven exploration
- Maintain explicit hypotheses over candidate action effects and dependencies.
- Estimate expected information gain from each possible probe.
- Choose probes that reduce uncertainty, not merely those with the highest immediate reward.
- Compare against random and simple uncertainty-only strategies with equal action budgets.
- Measure information gain, discoveries per action, success and calibration.

Gate: active exploration must improve a preregistered measure over random exploration on held-out seeds, with paired confidence intervals.

### C.6.3 — Autonomous causal experiment design
- Construct matched interventions to separate competing causal hypotheses.
- Detect confounding and missing comparison cells.
- Prefer the minimum-cost experiment that distinguishes the leading hypotheses.
- Demonstrate discovery of reversible effects, prerequisites and conjunctions without a manually scripted intervention order.
- Retain negative results and evidence provenance.

Gate: the learner independently selects informative experiments and recovers causal structure on hidden programs.

### C.6.4 — Open-world compositional transfer
- Compose previously learned affordances in novel combinations.
- Introduce new sensor families and action tokens without semantic labels.
- Test transfer to held-out rule combinations and graph structures.
- Compare frozen transfer, adaptive learning and cold-start under equal budgets.
- Verify restart and frozen-model identity.

Gate: measurable transfer to unseen compositions and novel variants without evaluator leakage.

### C.6.5 — Resource-aware home-machine evaluation
- Establish a reproducible CPU-only benchmark profile.
- Measure wall-clock latency, CPU time, peak RSS, heap, model bytes and evidence bytes.
- Sweep task count, object count, feature dimension and hypothesis count.
- Identify scaling limits and set explicit home-machine budgets.
- Do not extrapolate GitHub-host measurements to a user's PC.

Gate: published scaling curves and a practical minimum hardware profile supported by local or reproducible runner evidence.

### C.6.6 — Independent methodology audit
Audit data leakage, threshold tuning, seed separation, paired budgets, policy fairness, novelty calibration, hypothesis selection, repeated-seed dependence, frozen writes, persistence, confidence intervals and resource measurement.

## Implementation status (C.6 delivery)

All six planned work packages now have code, tests and a reproducible CI benchmark:
- C.6.1: `src/active-exploration.mjs` — calibrated open-set novelty detector.
- C.6.2: Bayesian expected-information-gain policy, predictive-uncertainty baseline and seeded random baseline.
- C.6.3: `src/causal-experiment-designer.mjs` — matched interventions, posterior updates, provenance and persistence.
- C.6.4: paired held-out causal-program identification across 80 untouched task seeds.
- C.6.5: CPU, wall-time, RSS, heap and serialized-size measurements.
- C.6.6: independent machine-readable audit and retained CI artifact.

See `SPRINT-1.1.9-C6-COMPLETION-REPORT.md` for interpretation boundaries. The CI benchmark, not this status statement, determines whether the empirical acceptance gates pass.

## Exit criteria

C.6 is complete only when:
1. Novelty detection separates known variation from unseen sensor families with calibrated uncertainty.
2. The system autonomously chooses informative probes and demonstrates greater information gain per action than random exploration.
3. Causal hypotheses are tested through matched interventions chosen by the learner.
4. Learned affordances compose on held-out combinations and novel variants.
5. Equal-budget baselines, paired statistics and an independent audit pass.
6. CPU-only scaling and memory measurements support a realistic home-machine configuration.

## C.5 baseline preservation

C.5 remains the immutable reference experiment. Do not silently change its sensor prototypes, thresholds, training seeds, held-out seeds, benchmark baseline or results. Any improvement must be a new version with a new untouched evaluation partition.
