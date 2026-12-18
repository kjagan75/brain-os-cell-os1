# E6.7 — Independent Re-review

## Review scope

Reviewed the E6 environment transformations, evaluator, test suite, E5 learner changes introduced on the E6 branch, multi-seed report and workflow integration. Prior review target: `ca1ce249bbd45d3b4168dd5d57a50beb8ced71e9`. Follow-up review target: E6.7.1 baseline and novelty-measurement corrections on the current E6 branch. Final report metrics and exact-head validation are to be appended after the new run completes.

## Findings

| Area | Verdict | Evidence |
|---|---|---|
| Latent-truth isolation | Pass | Learner receives only snapshots; latent labels are used by evaluator-side metrics and report diagnostics. |
| Invariance transformations | Pass | Identity/order, relation-token, feature-value and edge-order changes preserve pairwise family agreement at 1.00 across eight seeds. |
| Distribution-shift classification | Pass | Feature dropout, graph topology, novel feature combinations and partial visibility are separately labelled and tested; shifts are not reported as invariances. |
| Partial-evidence safety | Pass with limitation | Multi-exemplar matching, known-cue matching, two-cue minimum, similarity margin and abstention-to-candidate control-flow regression prevent false merges in the frozen shift suite. A further review found that a novel token was being promoted into a family prototype on first sight; matched families now store only cues used for the match, while novel tokens remain novelty until independently supported. Regression coverage confirms that a new token does not disrupt relation-pattern continuity. |
| Topology/novel-feature adaptation | Pass for tested worlds | SHIFT-02 and SHIFT-03 mean family F1 1.00, no false merges/splits; sequential topology adaptation reached the predeclared F1 threshold in one observation. |
| Partial entity visibility | Pass with residual errors | Mean family F1 0.908, coverage 0.938, no false merges and five false-split pairs across eight seeds. |
| Feature dropout | Limitation retained | Mean family F1 0.447, coverage 0.472, abstention 0.528, zero false merges and 48 false-split pairs. The learner is conservative but does not yet recover abstractions reliably from sparse feature evidence. |
| Sequential retention/recovery | Pass for tested topology shift | Mean baseline/shift/return F1 all 1.00, retention delta 0.00; adaptation and return recovery each reached threshold in one observation across eight seeds. |
| Baselines and novelty controls | Reworked | Added graph-role-only and combined feature-key-plus-graph-role baselines. The earlier false-novelty rate was tautological because the detector logs only first-seen dictionary tokens; it is no longer presented as a false-positive metric. Novelty is explicitly labelled exact token-vocabulary accounting, not semantic novelty detection. Final baseline scores await the exact-head report. |
| Evidence and reproducibility | Pass | Deterministic eight-seed report, raw pair denominators, false merge/split counts, coverage, abstention, novelty diagnostics and evidence-trace checks are retained. |
| Workflow governance | Pass | E6 is integrated into the existing BRAIN-OS CI and Release Validation workflows; no new workflow was added. |

## Important interpretation

The feature-dropout result is not a pass for general partial-observation learning. It is an explicit limitation: insufficient or ambiguous evidence is withheld from family reuse, reducing false merges but increasing abstention and false splits. The current benchmark is synthetic and finite. It does not test arbitrary unseen environments, human semantic grounding, causal understanding, physical-world interaction or general AGI.

The high scores for topology shift, novel feature addition and sequential return apply only to the exact transformations and generator family described in `e6/E6_PLAN.md`. They must not be generalized beyond that scope. Exact-token novelty accounting cannot establish semantic novelty detection; the system has not yet been tested for false-positive semantic novelty or novelty under synonymy/renaming.

## Verdict

**Provisional PASS for bounded E6 synthetic unfamiliar-environment evaluation, with feature dropout and semantic novelty detection retained as open limitations.** The new baselines and novelty-accounting corrections require their exact-head CI/Release Validation report before final closure. This does not close real-world generalisation.

Exact final-head BRAIN-OS CI and Release Validation passed on `b441f1ec204de6dfb0d8952c35afc3692f208c54`: [CI run 50276347772](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/50276347772) and [Release Validation run 50276347652](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/50276347652). PR #285 remains draft and unmerged; no change to `main` or protected branches is authorised.
