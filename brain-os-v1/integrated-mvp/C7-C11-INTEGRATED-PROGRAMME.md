# BRAIN-OS C.7–C.11 Integrated Cognitive Development Programme

**Status:** Active programme specification; draft PR; no merge.
**Baseline:** C.5 and C.6 remain immutable and unmerged. This branch is stacked on the exact C.6 implementation head `2e8aeb1f933c4bf9b948a5d111be128079ab363a`.
**Purpose:** Develop a compact, CPU-first cognitive system that learns useful internal representations and models from experience, remembers across sessions, plans over multiple steps, grounds language in learned experience, and is evaluated on genuinely held-out tasks. This is a research programme, not an assertion that the system is AGI.

## 1. Baseline audit and reuse decisions

The exact-head C.6 workflow run [#49174215577](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/49174215577) completed successfully. Its shared-core, integrated Key-Lock MVP, and Sprint 1 integrated learning loop jobs all passed. C.6-specific tests, benchmark and audit passed. Earlier skipped jobs are conditional and are not failures.

Reuse rather than duplicate:
- **E2E-4:** compact unsupervised representation discovery, action-conditioned latent dynamics, model-based action selection, SQLite persistence and restart tests. Its 20-seed report explicitly limits the result to a low-dimensional linear synthetic world.
- **E2E-5:** active intervention-based causal coefficient learning and warm-start transfer. Preserve its negative result: the original active scheduler did not beat random on average.
- **E2E-6:** coverage floor followed by posterior information gain; 20-seed evidence showed lower coefficient RMSE than least-tested and random at the tested budgets, with bounded linear-world assumptions.
- **C.5:** unlabelled sensor representation, affordance/causal discovery, compositional planner and held-out baseline.
- **C.6:** open-set novelty/abstention, information-gain exploration, matched causal experiments, composition transfer and resource accounting.
- **Existing persistence:** inspect and reuse SQLite and the existing integrated MVP's experience ledger; do not introduce a second database or memory store without measured justification.
- **Existing relational planner:** its conservative requirement for validated transitions is a useful safety contract. Extend it to multi-step rollouts rather than bypassing it.

No benchmark result from one experiment is to be presented as evidence for another. Keep old E2E/EHN lines and source intact.

## 2. Programme architecture

One shared cognitive loop, seven cooperating capabilities:

1. Observe and encode: transform raw task observations into versioned, uncertainty-aware representations.
2. Retrieve: recall relevant episodes, concepts, skills and prior prediction errors.
3. Hypothesise: generate candidate structures from experience using a declared learner grammar/search bias; rank by simplicity, coverage and predictive fit.
4. Experiment: choose interventions by expected information gain per cost, with coverage and safety constraints.
5. Predict: predict action-conditioned consequences across a configurable horizon, including uncertainty.
6. Plan and act: compose learned skills, evaluate candidate trajectories, act only within evidence/budget limits, compare prediction with outcome and replan.
7. Communicate: map language to grounded concepts, relations, goals and evidence; produce explanations with traceable support and abstain when grounding is absent.

Core interfaces (initial target contracts; refine only with tests):
- `Representation.encode(observation) -> {vector, concepts, uncertainty, version}`
- `HypothesisGenerator.propose(experience, grammar, budget) -> candidates[]`
- `WorldModel.predict(state, action, horizon) -> {rollout, uncertainty, support}`
- `ExperimentPolicy.choose(hypotheses, candidateInterventions, budget) -> intervention`
- `Memory.storeEpisode / retrieve / consolidate / snapshot / restore`
- `Planner.plan(state, goal, horizon, budget) -> {plan, expectedUtility, uncertainty, evidence}`
- `Grounder.parse / verbalise / explain` using the learned concept/relation graph, not an external pretrained embedding.
- All learned artefacts carry schema version, provenance, training partition, evidence IDs and deterministic content hash where practical.

## 3. C.7 — Self-discovering world model

**Research question:** Can the learner invent useful candidate mechanisms from observations and action outcomes instead of receiving a finite correct hypothesis list?

Deliverables:
- C.7.1 Build an experience-to-hypothesis pipeline. Generate candidate variables, relations, transformations and interaction terms from observed data using a small explicit compositional grammar. The grammar is an inductive bias and must be documented; do not describe it as unconstrained invention.
- C.7.2 Score hypotheses on predictive likelihood, complexity/MDL penalty, calibration and stability across environments. Retain competing hypotheses where evidence is insufficient.
- C.7.3 Learn action-conditioned dynamics and causal structure from matched interventions; separate correlation from intervention-supported effects.
- C.7.4 Multi-step rollout model with uncertainty propagation, prediction-error tracking and out-of-support abstention.
- C.7.5 Transfer tests across unseen combinations, nuisance transforms and at least one held-out mechanism family not used to tune the grammar/search settings.

Acceptance gates:
- The evaluator's hidden mechanism is never passed to learner code.
- Candidate hypotheses are learner-generated, not selected from a hidden finite answer list.
- Compare against persistence, raw linear, random search, supplied-model oracle (upper bound only), and a simple non-compositional learner.
- Pre-register train/validation/test seeds and freeze grammar/search settings before final held-out evaluation.
- Report per-family predictive error, calibration, abstention, sample efficiency, complexity, CPU/RAM and serialized model size.
- Include negative controls and an independent audit of leakage.

## 4. C.8 — Continual learning and memory

Deliverables:
- C.8.1 Episodic memory for timestamped observations, actions, outcomes, context and prediction errors.
- C.8.2 Semantic memory for versioned concepts, relations, causal claims and confidence/provenance.
- C.8.3 Procedural memory for verified reusable skills/options and their preconditions/effects.
- C.8.4 Retrieval by relevance, recency, context and confidence; memory consolidation that compresses redundant episodes without deleting rare counterexamples.
- C.8.5 Continual adaptation across changing worlds with replay/rehearsal or other justified retention method; detect stale/conflicting knowledge.
- C.8.6 SQLite persistence, crash-safe transactions, schema migration, snapshot/restore and deterministic restart equivalence.

Acceptance gates:
- Learn task A, adapt to B, then retest A; quantify retention and interference.
- Test abrupt and gradual distribution shifts, rare-event retention, contradictory evidence and memory corruption/recovery.
- Compare no replay, bounded replay and consolidation variants at equal storage/compute budgets.
- Demonstrate no silent overwrite of contradictory causal evidence; preserve provenance and uncertainty.
- Report storage growth and retrieval latency as memory grows.

## 5. C.9 — Hierarchical reasoning and multi-step planning

Deliverables:
- C.9.1 Learn reusable skills/options from repeated successful action sequences; infer initiation conditions, internal policy and termination conditions.
- C.9.2 Hierarchical planner over goals, subgoals and options, with multi-step model rollouts and explicit uncertainty/cost.
- C.9.3 Risk-sensitive plan selection, budget limits, safe abstention and prediction-error-triggered replanning.
- C.9.4 Compare learned hierarchical plans with flat model-based search, shortest-path/oracle where available, random exploration and reactive greedy baselines.
- C.9.5 Generalise skills to new layouts, object identities and compositions without leaking test topology.

Acceptance gates:
- Multi-step prediction improves over one-step greedy and persists after restart.
- Report success, actions, wall-clock, planning expansions, model calls and calibration by horizon.
- Paired held-out seeds and equal interaction/computation budgets.
- On prediction mismatch, stop stale execution and replan; never continue a stale plan silently.

## 6. C.10 — Grounded language intelligence

**Scope:** language is an interface to the learned cognitive system, not a substitute LLM reasoning core.

Deliverables:
- C.10.1 Learn a small lexicon and compositional grammar from paired language-to-world demonstrations; map words/phrases to learned concepts, attributes, relations, actions and goals.
- C.10.2 Ground paraphrases and compositional instructions in the same internal concept graph; resolve references using context and memory.
- C.10.3 Generate explanations from retrieved evidence, causal structure and plan traces. Distinguish observed facts, inferred claims and uncertainty.
- C.10.4 Evaluate multilingual extension separately. The Thirukkural Tamil-to-English example is a later grounded-language demonstration: translation/explanation must be traceable to supplied text and learned semantic relations, and must not be presented as proof of general language understanding.

Acceptance gates:
- Hold out paraphrases, word combinations and instruction compositions, not merely random sentences.
- Measure semantic task success, grounding precision/recall, reference resolution, unsupported-claim rate and abstention.
- No pretrained LLM or embedding model in the core path. Optional LLM may only be an explicitly isolated comparison/interface and may not supply hidden labels or internal state.
- Explain every answer with evidence links to episodes/concepts/plans; abstain on unsupported meanings.

## 7. C.11 — Independent generalisation and intelligence evaluation

Deliverables:
- C.11.1 Independent benchmark suite spanning perception abstraction, hypothesis generation, causal intervention, memory, planning, language grounding and cross-domain transfer.
- C.11.2 Unseen task families and generators authored independently from the learner; hidden test definitions held by evaluator.
- C.11.3 Equal-budget comparisons and ablations; report uncertainty intervals, per-seed outcomes and failures, not only aggregate wins.
- C.11.4 Reproducible CPU-only profile on a normal home machine; separate CI-runner numbers from user-machine measurements.
- C.11.5 Independent leakage/methodology audit and a claim ledger stating exactly what has and has not been demonstrated.

Final gate is not a single pass/fail AGI score. It is a transparent evidence dossier across breadth, transfer, autonomy, reliability, memory, planning, language grounding and resource use. A result on synthetic tasks must remain labelled synthetic.

## 8. Shared execution plan and sequencing

Run the programme as one coordinated initiative with separate reviewable increments:
- **Stage 0 — integration contract:** freeze C.5/C.6 baselines; map E2E-4/5/6 modules to shared interfaces; add regression tests and provenance rules.
- **Stage 1 — C.7:** hypothesis generation and multi-step world model. This is the first implementation priority and the main research risk.
- **Stage 2 — C.8:** persistent episodic/semantic/procedural memory integrated with C.7 model versions.
- **Stage 3 — C.9:** hierarchical skills and multi-step planning using C.7 predictions and C.8 retrieval.
- **Stage 4 — C.10:** grounded language over the learned concepts, memories and plans.
- **Stage 5 — C.11:** independently authored held-out evaluation, ablations, audit and home-machine profile.
- Each stage has its own tests, benchmark, audit, completion report and draft PR or commit series. Keep the programme umbrella PR draft until each stage is independently validated. Do not merge any PR without explicit user approval.

## 9. Resource and engineering constraints

- Target CPU-only execution on ordinary home hardware; no dependency on GPU, hosted model APIs or pretrained LLM in the core.
- Prefer compact incremental algorithms and sparse structures; measure before adding neural/network complexity.
- Record wall time, process CPU, peak RSS, heap, model bytes, memory bytes, observations and inference/plan expansions.
- Deterministic seeds, frozen test partitions, immutable benchmark artefacts, schema-versioned snapshots and restart tests.
- Keep C.5/C.6 source and reports unchanged. New code should reuse tested primitives through explicit adapters; avoid copy/paste forks.
- No merge, release or claim of AGI without the user's explicit approval and an evidence review.

## 10. Immediate next implementation increment

C.7.1 integration audit and hypothesis-generation prototype:
1. Map E2E-4 representation/dynamics, E2E-5 intervention evidence and E2E-6 information-gain selector to the C.7 contracts.
2. Define a learner-side compositional hypothesis grammar from observable experience only.
3. Implement candidate generation, scoring and competing-hypothesis retention behind a new module; no edits to C.5/C.6.
4. Add tests proving hidden evaluator labels/mechanisms are inaccessible to learner code.
5. Build a small synthetic benchmark with held-out mechanism combinations and equal-budget baselines; keep the final untouched test split sealed until settings are frozen.
6. Run CI, retain JSON evidence and independent audit. Expand to C.7.2 only after the C.7.1 gate passes.

**Current programme status:** initiated; specification and baseline audit first. No new C.7 implementation benchmark has yet been run.