# Sprint 1.1.7 Phase C.3 — Robust generalisation

## Research question
Can independently discovered action-effect schemas transfer when entity identities/order and positions change, when multiple same-category distractors are present, and when the environment graph has a different topology?

## Observation boundary
The learner receives a symbolic graph (start, goal, undirected edges), five candidate doors with visible graph nodes but no indication of which door controls the goal, and five objects of the same visible category. Object IDs, object order, graph node labels, edge order, door order and object positions are randomised. Observations contain no task-family label, rule ID, causal target ID, topology-family label or goal-relevance marker. The simulator retains the causal door/object identity privately for transition and goal feedback. Object category vocabulary remains supplied; raw visual/sensor category discovery is not tested.

## Environment shifts
Each task contains five candidate doors and five same-category objects: one causal object is co-located with the goal-relevant door at a node whose removal disconnects start from goal (a start-goal articulation point); four distractor objects are co-located with decoy doors on non-articulation branch nodes. All doors are presented without a goal-relevance label. Three graph families are generated: chain with side branches; branched tree; and two cyclic chambers connected by a single bridge. The learner must infer which door/object pair is causal from graph connectivity and object positions. After the first successful action discovery, it probes all five same-category objects in fresh matched episodes using that action: one intervention produces goal completion and four do not. It then selects a structural predicate from a small generic feature library only if that predicate separates the positive candidate from all four negative candidates.

## Policies and equal interaction budget
Every held-out policy receives the same maximum of six environment actions per task, with identical task seeds paired across policies:
1. **Frozen transfer:** a persisted frozen schema applies the structural predicate selected from contrastive training evidence, identifies the causal object/door pair, applies its learned action and attempts the goal. No learning writes.
2. **Adaptive intervention:** retains the learned action schema but does not use the structural selector; it probes same-category candidates in shuffled order and updates evidence after verified success.
3. **Cold start:** has no learned schema and tests shuffled generic object/action interventions under the same six-action ceiling.

Evaluation: 300 held-out tasks (75 per rule family). The maximum action budget is equal; realised action counts are reported separately.

## Persistence and restart
Training discovers one action schema for each of the four rule families and performs five matched contrastive candidate probes per family (20 probe episodes total) to learn the object-selection predicate from one positive and four negative goal-feedback outcomes. The frozen snapshot is written as JSON. Held-out evaluation is launched in a separate Node.js process, which reads and restores the snapshot before testing. The report records distinct process IDs and a SHA-256 model hash; the frozen model hash is checked before and after held-out evaluation.

## Statistics
Paired differences use identical task seeds. A deterministic 10,000-replicate nonparametric bootstrap resamples paired task rows and reports percentile 95% confidence intervals for success-rate difference and mean action-count difference. The report also includes per-family and per-topology summaries, per-policy failure reasons, and per-task outcomes.

## Local development run (pre-CI)
| Policy | Success | Mean actions/task |
|---|---:|---:|
| Frozen transfer | 300/300 (100%) | 2.00 |
| Adaptive intervention | 300/300 (100%) | 3.92 |
| Cold start | 73/300 (24.33%) | 4.81 |

Paired comparisons (left minus right):

| Comparison | Success-rate difference, 95% CI | Action difference, 95% CI |
|---|---:|---:|
| Frozen − adaptive | 0.00 pp [0.00, 0.00] | −1.92 [−2.08, −1.76] |
| Frozen − cold start | +75.67 pp [+70.67, +80.33] | −2.81 [−2.90, −2.71] |
| Adaptive − cold start | +75.67 pp [+70.67, +80.33] | −0.88 [−1.07, −0.70] |

Restart verification passed locally: the evaluator ran in a distinct process, loaded the persisted model hash, and the frozen model remained unchanged. Cold-start failures were budget exhaustion; family/topology breakdowns are retained in the machine-readable report. These are local development-run results for the contrastive-selector implementation. Exact-head GitHub Actions validation for this implementation is pending.

## Acceptance criteria
- [x] Entity IDs/order and graph node/edge labels randomised.
- [x] Four same-category distractors and five candidate doors in each held-out task.
- [x] Three structurally distinct graph topologies exercised.
- [x] Goal-relevance marker, target identity, task family and topology label absent from learner observations.
- [x] Four action schemas discovered from generic interventions and goal feedback.
- [x] Frozen transfer uses a selector learned from one positive and four negative contrastive intervention outcomes.
- [x] Frozen, adaptive and cold-start policies share a six-action maximum and paired task seeds.
- [x] Persisted model restored in a separate process before held-out evaluation.
- [x] Paired 95% bootstrap intervals, per-family/topology summaries and failure reasons emitted.
- [x] Exact-head Phase C.3 GitHub Actions contract tests, benchmark and artifact inspection pass.

## Exact-head GitHub Actions result
Commit: `ee3f19d5dfd5521186162ea99b534c78a7c1b58d`. The Phase C.3 tests and benchmark passed in GitHub Actions run `49164432838`; artifact `brain-os-phase-c3-robust-generalisation` (ID `16697147767`) was downloaded and inspected.

Training selector evidence: each of the four families independently identified the same structural predicate after five matched candidate probes: one positive goal-enabling object and four negative distractors. The persisted model hash matched after restoration in a distinct Node.js process, and the frozen model remained unchanged.

| Policy | Success | Mean actions/task |
|---|---:|---:|
| Frozen transfer | 300/300 (100%) | 2.00 |
| Adaptive intervention | 300/300 (100%) | 4.10 |
| Cold start | 69/300 (23.00%) | 4.83 |

Paired differences (left minus right), 95% bootstrap CIs:

| Comparison | Success-rate difference | Action difference |
|---|---:|---:|
| Frozen − adaptive | 0.00 pp [0.00, 0.00] | −2.10 [−2.26, −1.93] |
| Frozen − cold start | +77.00 pp [+72.33, +81.67] | −2.83 [−2.91, −2.74] |
| Adaptive − cold start | +77.00 pp [+72.33, +81.67] | −0.73 [−0.90, −0.56] |

Frozen and adaptive policies succeeded on all 75 tasks in each rule family and across all three topology families. Cold-start success by family was key 16/75, switch 15/75, pressure 23/75 and blocker 15/75; all cold-start failures were budget exhaustion. The separate Sprint 1 integration/restart job in the broader workflow was still running when this Phase C.3 evidence was inspected.

