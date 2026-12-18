# E6.7 — Independent Re-review

## Review scope

Reviewed the E6 environment transformations, evaluator, test suite, E5 learner changes introduced on the E6 branch, multi-seed report and workflow integration. Prior review target: `ca1ce249bbd45d3b4168dd5d57a50beb8ced71e9`. Follow-up review target: `42644429303b2de32ec8445b8b8b89efba356904`, including E6.7.1 baseline, novelty-accounting and baseline-acceptance-gate corrections. Final report metrics are available from the E6.7.1 run; exact-head validation for the final documentation head remains pending.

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
| Baselines and novelty controls | Pass with scope limitation | Mean graph-role-only F1 by SHIFT-01/02/03/04: 0.400/0.378/0.400/0.078; feature-key-plus-graph-role: 0.224/0.398/0.100/0.050. Key/value and shuffled-feature controls are 0.000. SHIFT-03 exact vocabulary accounting covers 40/40 novel tokens; semantic novelty detection and false-positive semantic novelty are not measured. The learner exceeds both graph-role-only and combined feature-key-plus-graph-role baselines on each frozen shift. |
| Evidence and reproducibility | Pass | Deterministic eight-seed report, raw pair denominators, false merge/split counts, coverage, abstention, novelty diagnostics and evidence-trace checks are retained. |
| Workflow governance | Pass | E6 is integrated into the existing BRAIN-OS CI and Release Validation workflows; no new workflow was added. |

## Important interpretation

The feature-dropout result is not a pass for general partial-observation learning. It is an explicit limitation: insufficient or ambiguous evidence is withheld from family reuse, reducing false merges but increasing abstention and false splits. The current benchmark is synthetic and finite. It does not test arbitrary unseen environments, human semantic grounding, causal understanding, physical-world interaction or general AGI.

The high scores for topology shift, novel feature addition and sequential return apply only to the exact transformations and generator family described in `e6/E6_PLAN.md`. They must not be generalized beyond that scope. Exact-token novelty accounting cannot establish semantic novelty detection; the system has not yet been tested for false-positive semantic novelty or novelty under synonymy/renaming.

## Verdict

**PASS for bounded E6 synthetic unfamiliar-environment evaluation, with feature dropout and semantic novelty detection retained as open limitations.** The revised baselines and vocabulary-accounting scope are supported by the eight-seed report. This does not close real-world generalisation.

Exact final-head validation passed on `fe95fa1bfd87f9ab3dd1f37bb04999899d258bad`: [BRAIN-OS CI run 50277684600](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/50277684600) and [Release Validation run 50277677742](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/50277677742). PR #285 remains draft and unmerged; no change to `main` or protected branches is authorised.
