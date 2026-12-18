# E6 — Unfamiliar-Environment Generalisation and Adaptation

**Status:** E6.0–E6.7.1 measurement review complete for bounded synthetic evaluation; exact final-head BRAIN-OS CI and Release Validation are pending.
**Parent:** E5.6 bounded open-world structural discovery prototype.
**Base:** E5.6 final candidate `749ddb4cc04d4850e73f820284082924c9c7bdb5`.
**Scope:** Separate E6 branch and stacked draft PR. No merge, protected-branch mutation, or change to `main`.

## Objective

Determine whether E5's learned structural hypotheses remain useful when an environment changes along dimensions that were not jointly represented in the training observations. E6 tests invariance, robustness, novelty detection, safe abstention, adaptation cost, catastrophic interference and recovery. It must identify where the current learner fails rather than tune away failures or relabel synthetic success as real-world understanding.

## Evaluation principles

1. Keep evaluator-only latent truth outside learner observations.
2. Train and evaluate on disjoint entity identities and world seeds.
3. Freeze the transformation protocol before inspecting the aggregate results.
4. Use multi-seed results, raw counts and denominators; report each shift independently.
5. Include simple baselines and negative controls; do not report F1 alone.
6. Separate invariance tests (meaning-preserving changes) from genuine distribution shifts (changes to observation structure).
7. A shift that cannot be identified from available evidence must remain unknown; do not invent semantic equivalence.
8. No external actions, web dependency, LLM oracle, or parallel persistence store.
9. Preserve E5 evidence and learner behaviour; E6 changes are isolated until a measured defect justifies a learner modification.

## Frozen environment families

| ID | Change | Expected behaviour | Category |
|---|---|---|---|
| INV-01 | Entity ID and entity-order permutation | Same structural assignments up to label permutation | Invariance |
| INV-02 | Opaque relation-token renaming | Preserve family assignments | Invariance |
| INV-03 | Feature-value bijection | Preserve key-structure assignments; disclose that values are not learned | Invariance |
| INV-04 | Relation edge order permutation | Preserve assignments | Invariance |
| SHIFT-01 | Feature dropout / partial observations | Avoid unsupported merges; quantify coverage and false merges/splits | Distribution shift |
| SHIFT-02 | Graph degree/topology shift | Detect changed role statistics; report family assignment degradation | Distribution shift |
| SHIFT-03 | Novel feature co-occurrence combinations | Detect novelty; abstain or form candidate families without asserting transfer | Distribution shift |
| SHIFT-04 | Partial entity visibility | Preserve evidence provenance; quantify incomplete relation coverage | Distribution shift |
| SHIFT-05 | Sequential environment change and return | Measure adaptation, retention and catastrophic interference | Non-stationarity |

## Milestone sequence

- **E6.0 — Protocol and threat model:** define transformations, invariants, shift cases, truth isolation and acceptance gates.
- **E6.1 — Independent environment suite:** deterministic transformations with disjoint identities and seeds; test that invariance transforms preserve latent truth and shift transforms are explicitly labelled.
- **E6.2 — Invariance evaluation:** measure assignment stability across ID/order/token/value/edge-order transformations; compare against E5 baseline.
- **E6.3 — Adversarial distribution shifts:** feature dropout, topology changes, novel feature combinations and partial visibility; report pairwise metrics, coverage, novelty, false merges/splits and abstention.
- **E6.4 — Sequential adaptation and retention:** train → shift → return; measure pre/post performance and evidence trace integrity; detect catastrophic interference.
- **E6.5 — Failure analysis and bounded corrections:** implemented bounded multi-exemplar matching, missing-feature-as-unknown comparison for partial queries, known-cue matching separated from novel-token detection, a minimum two-known-cue rule, ambiguity margin and corrected abstention-to-candidate control flow. Regression tests cover the discovered false-merge/control-flow defects.
- **E6.6 — Multi-seed independent evaluation:** completed on eight frozen seeds with held-out world identities. The retained report includes raw pair denominators, false merges/splits, assignment coverage, abstention, novelty diagnostics, adaptation/recovery and evidence traces.
- **E6.7 — Independent review and closure decision:** independent code/protocol/evidence review completed; E6.7.1 added baseline/novelty measurement corrections. Final exact-head CI and Release Validation are pending.

## Metrics

- Family pairwise precision, recall, F1, true/false merge and split pair counts.
- Assignment coverage and abstention rate.
- Exact feature-token vocabulary accounting only; semantic novelty precision and false-positive performance are not evaluated.
- Invariance assignment agreement after canonicalising cluster labels.
- Adaptation cost (observations until a predeclared recovery threshold).
- Retention delta before shift versus after return.
- Evidence provenance consistency and deterministic reproducibility.
- Baselines: feature-key-only, key/value signature, graph-role-only, combined feature-key plus graph-role, identity memorisation and shuffled-feature control. Exact feature-token novelty is vocabulary-membership accounting only; semantic novelty precision/false-positive performance is not claimed.

## Closure gates

- Every invariance transformation must preserve evaluator latent truth and be reproducible.
- The E5 learner should maintain high assignment agreement under meaning-preserving transformations; any failure must be explained and either fixed or retained as an explicit limitation.
- Genuine shifts must not be mislabeled as invariances.
- Metrics include raw denominators, coverage and false merge/split counts.
- Sequential evaluation must quantify adaptation and retention; no hidden label leakage.
- Any learner correction must have a regression test and be evaluated on untouched seeds.
- E6 closure requires independent review and both existing BRAIN-OS CI and Release Validation on the exact final commit.

## Honest completion statement

E6 can establish bounded generalisation and adaptation properties in the explicitly generated environments. It cannot establish real-world transfer, semantic understanding, causal reasoning, autonomous agency, consciousness or AGI.


## E6.5 correction record and E6.6 results

The first evaluation exposed a severe partial-observation failure and a separate abstention-control-flow defect. Corrections were deliberately conservative:
- Family hypotheses retain up to 32 distinct observed structural exemplars rather than relying on one prototype.
- Missing query features are treated as unknown only when at least two known cues remain; extra novel tokens are not silently treated as missing.
- Similarity is computed from cues already represented by learned family hypotheses. Newly appearing tokens are still recorded as novelty.
- A single known feature cue is insufficient to reuse a family; an ambiguous best-vs-second-best score also abstains.
- When matching is rejected, the learner now actually creates a new uncertain candidate instead of retaining the selected family internally.

Eight-seed evaluation results (mean family F1; all raw pair counts remain in the artifact):

| Gate | Mean F1 | Mean coverage | Mean abstention | Total false merges | Total false splits |
|---|---:|---:|---:|---:|---:|
| INV-01 identity/order | 1.00 agreement | — | — | — | — |
| INV-02 relation-token rename | 1.00 agreement | — | — | — | — |
| INV-03 feature-value bijection | 1.00 agreement | — | — | — | — |
| INV-04 relation-edge reorder | 1.00 agreement | — | — | — | — |
| SHIFT-01 feature dropout | 0.447 | 0.472 | 0.528 | 0 | 48 |
| SHIFT-02 directed-star topology | 1.000 | 1.000 | 0.000 | 0 | 0 |
| SHIFT-03 novel feature co-occurrence | 1.000 | 1.000 | 0.000 | 0 | 0 |
| SHIFT-04 partial entity visibility | 0.908 | 0.938 | 0.062 | 0 | 5 |

Sequential train → topology shift → return-to-baseline:
- Mean baseline F1: 1.00.
- Mean shifted F1: 1.00.
- Mean return F1: 1.00.
- Mean retention delta: 0.00.
- Stable shift performance reached in one observation; baseline recovery reached in one observation in all eight seeds.
- Evidence provenance remained consistent.

**Known limitation:** feature dropout remains difficult. The learner abstains on underdetermined observations, yielding low coverage and false splits rather than false merges. This is not claimed as robust completion of arbitrary partial-observation generalisation. Results are synthetic and limited to these frozen transformations and seeds.


Additional E6.6 controls:
- Mean feature-key-only baseline F1 by shift: SHIFT-01 0.224; SHIFT-02 0.500; SHIFT-03 0.100; SHIFT-04 0.529.
- Mean graph-role-only baseline F1 by shift: SHIFT-01 0.400; SHIFT-02 0.378; SHIFT-03 0.400; SHIFT-04 0.078.
- Mean feature-key-plus-graph-role baseline F1 by shift: SHIFT-01 0.224; SHIFT-02 0.398; SHIFT-03 0.100; SHIFT-04 0.050.
- Mean key/value-signature and shuffled-feature-control F1: 0.000 for each tested shift family.
- Mean graph-role-only baseline F1 by shift: SHIFT-01 0.400; SHIFT-02 0.378; SHIFT-03 0.400; SHIFT-04 0.078.
- Mean feature-key-plus-graph-role baseline F1 by shift: SHIFT-01 0.224; SHIFT-02 0.398; SHIFT-03 0.100; SHIFT-04 0.050.
- The learner's mean F1 exceeds both graph-role-only and combined feature-key-plus-graph-role baselines on all four frozen shifts.
- SHIFT-03 exact vocabulary accounting: 40 of 40 novel feature tokens were recorded across eight seeds. This is dictionary-membership accounting, not an independent novelty classifier. Semantic novelty false-positive rate is **not estimable** and is reported as null; semantic novelty (including synonymy and renamed concepts) was not evaluated.


## Final exact-head validation

- Exact-head validation for the E6.7.1 measurement-correction candidate is pending; the prior b441 validation is not treated as final.


## E6.7.1 measurement correction

The evaluator now distinguishes exact token-vocabulary change from semantic novelty. Since first-seen-token logging is dictionary membership, false-positive novelty is not an independently measurable outcome and is reported as null. The report explicitly marks semantic novelty evaluation as not performed. Added graph-role-only and feature-key-plus-graph-role baselines to strengthen the simple-cue comparisons. E6.7 closure requires the exact-head report and both workflows to pass.
