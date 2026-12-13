# Sprint 1.1.8 — C.5 Open-World Representation and Affordance Discovery

## Why this is the next stage

C.4 demonstrated that a frozen causal model can compose a three-step symbolic action chain and transfer it across unseen layouts and four generated topology families. However, the learner still receives supplied symbolic object categories, entity references, visible state properties and node locations.

C.5 removes those semantic category labels. The next research question is whether BRAIN-OS can build useful internal object/state representations and action affordances from experience rather than having the representation supplied by the task designer.

This is a research stage, not a claim that the system already has open-world perception or AGI.

## Design constraints

- No pretrained LLM or externally pretrained embedding model in the core learning path.
- Learner-facing observations contain anonymous entity references and low-dimensional sensor feature vectors, not object type names, task-family labels, rule IDs, target markers, latent fact names or prerequisite lists.
- Action primitives are anonymous tokens (for example, `u0`, `u1`, `u2`); their semantics are not disclosed to the learner.
- Hidden environment programs remain evaluator-only and inaccessible to learner APIs.
- The initial environment uses synthetic continuous/multichannel sensor observations with nuisance transformations. It is an intermediate step toward raw visual/audio/tactile inputs, not a substitute for them.
- Use held-out object variants, task compositions and environment seeds. Freeze the representation before evaluation.
- Measure CPU time, memory, evidence volume and sample efficiency to keep the architecture suitable for ordinary home hardware.

## Work breakdown

### C.5.1 — Unlabelled sensor environment

Build a new environment independent of the C.4 symbolic object API:
- Objects expose anonymous feature vectors and changing sensor values.
- Appearance vectors vary under controlled nuisance transformations while preserving latent affordances.
- Anonymous actions produce observable before/after changes.
- Hidden causal programs and target identities stay evaluator-only.
- Include decoys, irrelevant features, sensor noise and multiple graph topologies.
- Provide an evaluator-only score interface that cannot be passed into the learner.

Gate: automated tests prove that no semantic category, rule, target or prerequisite metadata is present in learner observations or action responses.

### C.5.2 — Experience-derived representation learning

Build a compact representation learner:
- Learn stable object/state groupings from repeated observations and intervention outcomes.
- Separate nuisance variation from behaviorally relevant features.
- Track uncertainty and abstain when evidence does not support a stable grouping.
- Persist/freeze the representation and verify restart identity.
- Do not use evaluator labels to select features, tune thresholds or train the learner.

Gate: representation stability across nuisance transformations and held-out variants, measured with evaluator-only metrics after the model is frozen.

### C.5.3 — Affordance and causal schema discovery

- Learn which anonymous actions change which latent state dimensions.
- Infer reversible effects and prerequisites from matched interventions.
- Distinguish causal evidence from co-occurrence using controlled contrasts.
- Link learned affordances to the internal representations from C.5.2.
- Preserve explicit evidence provenance and confidence.

Gate: discover held-out action-effect and prerequisite structures without semantic labels.

### C.5.4 — Compositional transfer

- Compose learned affordances into multi-step plans.
- Test new combinations of previously learned components.
- Transfer across unseen object variants and topology families.
- Compare frozen transfer, adaptive exploration and cold-start policies under equal budgets.
- Test planning after persistence/restart.

Gate: measurable paired improvement on untouched tasks without evaluator leakage.

### C.5.5 — Resource-aware benchmark

Report:
- Held-out success and completion efficiency.
- Paired bootstrap confidence intervals.
- Sample efficiency and number of interventions.
- Representation stability and calibration.
- CPU time, peak memory and model/evidence size.
- Comparisons with random exploration and a simple non-learning baseline; an evaluator-oracle upper bound may be reported separately and must not be mixed with deployable baselines.

### C.5.6 — Independent methodology audit

Audit observation/API leakage, partition separation, equal budgets, hidden-label use, post-freeze writes, threshold selection, repeated-seed dependence, persistence and resource accounting. Retain all machine-readable reports, including negative results.

## Exit criteria

C.5 is complete only when:
1. Learner APIs contain no semantic object/task labels or latent program data.
2. The representation is learned from interaction evidence and stable across held-out nuisance transformations.
3. Affordances and causal prerequisites are independently discovered.
4. The planner composes those learned representations and affordances on held-out tasks.
5. Equal-budget baselines, paired statistics and an independent audit pass.
6. Model persistence and resource measurements are reproducible.

## Relationship to C.4

C.4 remains the validated symbolic causal-composition benchmark and should not be rewritten to pretend it used unlabelled perception. C.5 is a separate experimental track that can reuse validated planning/evidence interfaces only through explicit adapters. Preserve all C.4 artifacts and keep the new sensor representation learner independently testable.

## C.5.1 implementation started

Implemented `src/unlabelled-sensor-environment.mjs` and `test/phase-c5-1-unlabelled-sensor-environment.test.mjs`.

The environment exposes only anonymous entity references, 8-channel numeric sensor features, 3-channel changing state vectors, node locations and anonymous action tokens (`u0`, `u1`, `u2`). Latent archetypes, target selection, action effects and prerequisite facts remain in a private evaluator registry. Four topology generators, nuisance scale/offset variation, controlled sensor noise, distractors, deterministic seeds and reset are included.

C.5.1 contract tests cover semantic-label leakage, numeric sensor shape, deterministic/nuisance variation, prerequisite enforcement, visible state changes, evaluator separation and reset. CI now runs the focused C.5.1 suite on this branch and on PRs targeting the C.4 branch.

This is still a synthetic low-dimensional sensor environment. It does not claim raw image perception or a learned representation yet; those are C.5.2 deliverables.

## C.5.2 implementation

Added `src/experience-representation-learner.mjs` and `test/phase-c5-2-representation-learning.test.mjs`.

The learner performs per-vector centering/scaling, then incremental online clustering with a fixed, preregistered distance threshold. It uses only anonymous numeric features and entity references for deduplication; no semantic labels, evaluator truth, pretrained embeddings or task metadata enter the update path. It exposes confidence and abstention, freezes, snapshots/restores and hashes the representation.

Tests cover three emergent clusters from four training seeds, 60/60 held-out object assignments across five nuisance-transformed seeds (cluster-to-class alignment is fixed using training seeds only), common gain/offset normalization, duplicate suppression, freeze/restart identity and safe abstention. The evaluator's latent archetype mapping is used only after freezing and only to score representation quality.

The distance threshold is fixed before the held-out evaluation; no test-seed tuning is performed. This is a compact symbolic-feature clustering baseline, not a deep neural representation or raw sensory perception model.

## C.5.2–C.5.6 implementation and measured outcome

All remaining C.5 phases are implemented:
- C.5.2 `src/experience-representation-learner.mjs`: nuisance-normalized online clustering, confidence/abstention, freeze/snapshot/restore/hash.
- C.5.3 `src/unlabelled-causal-experience.mjs`: visible before/after interventions adapted to the causal evidence learner; action effects, reversible changes and prerequisites discovered from generated-environment experience.
- C.5.4 `src/unlabelled-compositional-planner.mjs`: dependency-graph action ordering, representation-based target candidate selection, visible action feedback and safe abstention.
- C.5.5 `bench/phase-c5-compositional-benchmark.mjs`: paired held-out benchmark and resource measurements.
- C.5.6 `bench/phase-c5-audit.mjs`: independent machine-readable methodology audit.

Exact CI run #49171739208 passed all C.5.1–C.5.6 steps in the integrated MVP job. Benchmark artifact `brain-os-phase-c5-evidence` contains both the JSON benchmark report and audit (90-day retention).

Measured result: learned planner 80/80 (100%) on held-out seeds 6000–6079, mean 7.525 actions; random cold-start ordering 0/80, mean 12 actions. Maximum budget 12 per policy/task, same paired seeds, four topology generators. Paired success difference +100 pp (bootstrap 95% CI [100,100]); paired action difference −4.475 (95% CI [−4.95,−4.00]). All 14 audit checks passed.

Resource snapshots on the CI runner: approximately 695 ms training+evaluation elapsed; 2,739-byte model JSON; 206,455-byte evidence JSON / 168 records; heap 5.5→12.5 MB and RSS 52.1→96.8 MB. These are runner snapshots, not home-machine peak-memory claims.

See `SPRINT-1.1.8-C5-COMPLETION-REPORT.md` for methodology and limitations. The result remains bounded to synthetic numeric sensors and finite latent archetypes; no raw perception or AGI claim is made.
