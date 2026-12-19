# E3 Developmental Learning — plan and evidence

## Purpose

Move beyond isolated fact lookup toward learning from sequences of observations and accumulated experience. E3 follows the agreed developmental sequence:

1. Detect and classify observations.
2. Associate observations within episodes.
3. Build durable episodic memory.
4. Recognise recurring patterns.
5. Learn candidate cause/effect relationships.
6. Build an internal world model.
7. Predict outcomes and update from prediction error.
8. Plan bounded actions.
9. Generalise through abstract representations and reasoning.
10. Evaluate learning quality (metacognition).
11. Improve learning mechanisms only when held-out evidence supports the change.

Dependencies should be respected: causal claims must not be inferred from correlation alone; prediction must be evaluated on held-out episodes; planning must use a versioned world model and bounded actions.

## E3.1 — Observation representation, classification and episodic association

**Implemented in this increment**
- A typed observation record: episode ID, subject, feature, value, evidence source and confidence.
- Explicit feature-to-category classification. Unknown features remain `unclassified`; the system does not guess their meaning.
- Atomic SQLite episode storage with all observations retained.
- Idempotent exact replay; reuse of an episode ID with changed content is rejected.
- Episode-level directional category co-occurrence counts and conditional frequencies.
- Repeated observations of a category within one episode do not inflate episode support.
- Associations exclude unclassified observations and are explicitly non-causal.
- CLI demonstration uses three fixed synthetic episodes and is safe to rerun against the same SQLite database.

**Current evidence boundary**
This is symbolic classification using supplied rules and co-occurrence counting over synthetic observations. It does not yet perceive raw sensory input, learn classification rules, identify temporal sequence structure, infer causation or build a predictive world model.

**Acceptance gates**
- Validation of observation fields and finite confidence.
- Explicit unknown handling.
- Atomic persistence, restart retrieval and duplicate replay protection.
- Episode-level support counts and conditional-frequency calculations.
- Full regression suite and CLI evidence.

## Remaining E3 increments

| Increment | Scope | Promotion gate |
|---|---|---|
| E3.2 | Temporal/ordered episode representation and event sequence patterns | Implemented; held-out sequence recognition tested with training-only fitting and explicit abstention on ties |
| E3.3 | Repeated-pattern discovery from accumulated episodes | Implemented baseline; episode-level support and held-out false-discovery/recall metrics tested |
| E3.4 | Candidate cause/effect learning | Controlled randomized matched-pair estimator implemented; observational data rejected; broader causal validation remains open |
| E3.5 | Versioned internal world model | Implemented observed-fact model with context-specific queries, historical versions and explicit ambiguity; inference integration remains open |
| E3.6 | Outcome prediction and prediction-error updates | Chronological held-out calibration and distribution-shift tests |
| E3.7 | Bounded planning over learned model | Safe action limits, cost accounting and model-misspecification tests |
| E3.8 | Abstract representation, compositional transfer and robust generalisation | Held-out entities/tasks, independent grammars, stochastic outcomes, drift and comparison with direct memorisation |
| E3.9 | Metacognitive learning evaluation | Independent task families and calibrated uncertainty |
| E3.10 | Learning-mechanism adaptation | Replicated benefit over fixed baselines; no promotion from synthetic-only wins |

## Architecture and governance

- Keep E3 independent in the E0 package; do not import or alter existing BRAIN-OS/NLCI implementation code.
- Reuse the same SQLite database file but keep developmental tables separate from existing experience/fact and relational-memory tables.
- Preserve raw observations and provenance; derived associations must remain distinguishable from observations.
- Do not silently convert co-occurrence into causality or asserted knowledge.
- No changes to protected objectives, no arbitrary execution, external spend, credentials, self-modifying deployment or merge to main.
- Keep PR #265 draft and unmerged pending explicit user approval.

## Next implementation target

E3.2 should add ordered event sequences to episodes and a simple, explicit pattern-counting baseline. It must compare observed sequence prefixes with held-out next-event outcomes, preserve timestamps/order, and avoid using held-out future events during learning.


## E3.2 — Ordered event sequences and next-event pattern baseline

**Implemented in the follow-on increment**
- Added typed temporal events with episode ID, contiguous position, category, source and confidence.
- Added SQLite persistence for ordered episodes, events and adjacent-category transition counts.
- Exact replay is idempotent; changed replay under the same episode ID is rejected.
- Transition ties produce an abstention rather than arbitrary selection.
- Added a first-order transition-frequency model and a global-majority baseline.
- Evaluation fits on training sequences only, then scores held-out transitions; changing held-out labels cannot change fitted predictions.
- CLI demonstration persists six synthetic training episodes and separately evaluates three held-out sequences.

**Interpretation boundary**
The model learns transition frequencies in a stipulated symbolic event vocabulary. It does not learn event semantics, time duration, causal relations or general sequence structure. The synthetic held-out examples are a narrow proof of implementation and leakage separation, not evidence of real-world transfer.

**Acceptance evidence**
- Contiguous position and single-episode validation.
- Restart persistence, idempotent replay and changed-replay rejection.
- Unknown-prefix abstention and tie handling.
- Held-out labels cannot influence training forecasts.
- CLI reports accuracy and coverage separately.


## E3.3 — Repeated sequence pattern discovery

**Implemented in this increment**
- Added contiguous symbolic n-gram mining for configurable pattern lengths and minimum support.
- Support is counted per episode, so repeated occurrences within one episode do not inflate recurrence evidence.
- Added a held-out evaluation that compares patterns mined from training episodes against independently recurring patterns in held-out episodes.
- Reports true-positive, false-positive and missed patterns, precision, recall and F1.
- The CLI emits a separate held-out pattern-evaluation result.

**Evidence boundary**
This discovers recurring symbolic sequences in a small predefined vocabulary. It does not infer meaning, causal mechanisms, or generalisable abstractions. The synthetic held-out set deliberately repeats the same motifs, so perfect metrics validate implementation and split separation, not open-world learning.


## E3.4 — Controlled intervention effect estimation

**Implemented in this increment**
- Added typed intervention trials with explicit pair IDs, context, treatment assignment, outcome and assignment mode.
- Added a paired average-risk-difference estimator with standard error and a 95% normal-approximation interval.
- Requires at least two complete matched pairs, one treated and one control per pair, identical context within each pair, unique trial IDs and explicitly randomized assignment.
- Observationally assigned records are rejected as causal evidence.
- Added a reproducible synthetic randomized study and CLI report.

**Interpretation boundary**
This is a basic estimator for controlled randomized matched-pair data. It does not discover causal graphs, infer causes from passive correlations, handle arbitrary confounding, estimate heterogeneous effects, or establish that a synthetic treatment has real-world meaning. The confidence interval uses a normal approximation and needs further statistical validation for small samples and non-binary outcomes.


## E3.5 — Versioned context-aware world model

**Implemented in this increment**
- Added append-only SQLite world-model versions and episode provenance.
- Ingests only typed direct observations; derived associations and causal hypotheses cannot be inserted as observed facts.
- Stores subject, feature/relation, value, source, confidence and episode context.
- Context-specific queries can retrieve a value under a matching condition.
- Context-free queries preserve conflicting values as an explicit ambiguous belief; the model never silently chooses the highest-confidence value.
- Historical versions remain queryable; exact episode replay is idempotent and changed replay is rejected.
- CLI demonstrates water state under two different temperature contexts and the ambiguity of a context-free query.

**Interpretation boundary**
This is a symbolic observed-fact store with a simple context assembled from other observations in the same episode. It is not a complete physical world model, does not infer dynamics, and does not resolve temporal or causal dependencies. The context representation is currently exact-match and will need generalisation tests before broader use.


## E3.6 — Predictive learning and prediction-error correction

Implemented as an isolated predictive module and CLI example. The contract stores trial/context/horizon, pre-outcome probability, evidence counts and model version. Outcomes can only resolve existing forecasts; unresolved outcomes are not failures; replay is idempotent and conflicts are rejected. A context/horizon Beta-Bernoulli baseline updates only after outcome observation. Signed and squared errors are retained. Evaluation reports Brier score, log loss, signed/absolute error and a coarse ten-bin calibration gap, and uses chronological prequential held-out scoring with a pooled baseline and per-context metrics. SQLite preserves forecasts and updates across restarts. Binary synthetic baseline only; no action policy promotion or semantic/causal claim.

Acceptance evidence: E0 push and pull-request validation passed at commit `cb3b325732c3cde2dc3f6d76974a50f34dd5223e` (137 tests each); deterministic CLI demonstration and evidence upload passed.


## E3.6.9–E3.6.13 — robustness closure work

The predictive robustness experiment now evaluates 30 independent synthetic
seeds in two regimes: stable context rates and abrupt reversal of the two
context rates after training. It compares context-conditioned prequential
forecasts with a pooled baseline and reports paired-seed uncertainty,
Brier/log-loss and calibration diagnostics. The CLI includes this report.

Additional regression tests cover both signed prediction-error directions,
idempotent outcome replay after subsequent model updates, current-version
reporting, malformed prior parameters, deterministic repeated-seed output,
and invalid experiment settings.

**Status:** implementation validated at commit `cb3b325732c3cde2dc3f6d76974a50f34dd5223e`; E0 push and pull-request validation passed (137 tests each), and deterministic CLI demonstration plus evidence upload passed. A second-pass code audit found no remaining E3.6 correctness or leakage defect in the reviewed paths. This is an internal technical review, not external human approval.

Recorded 30-seed results (6,000 held-out predictions per regime):
- Stable rates: context-model Brier 0.1575 vs pooled baseline 0.2500; paired improvement +0.0925, 95% seed-bootstrap interval [0.0878, 0.0970]; mean calibration gap 0.0312.
- Reversed rates: context-model Brier 0.4021 vs pooled baseline 0.2502; paired improvement -0.1519, 95% seed-bootstrap interval [-0.1572, -0.1469]; mean calibration gap 0.4870.

The distribution-shift failure is a retained limitation: the current context estimator is not robust to abrupt reversal. Do not promote it into action selection. E3.6 is ready to hand off to E3.7 as a separately gated bounded-planning increment.


## E3.7 — Bounded planning

Implemented as a separate simulation-only planner. The `candidate_from_forecast`
adapter consumes an E3.6 `Forecast` directly and preserves its context/horizon,
pre-outcome probability and observed evidence count. Candidate actions carry
context/horizon, a predicted binary success rate and evidence count, benefit,
cost, risk, reversibility and a simulation-only declaration. The planner uses
a Wilson lower confidence bound in a conservative utility score, applies
budget/risk/evidence gates, rejects irreversible or non-simulation candidates,
and abstains on an explicit distribution-shift flag. No action executor exists.

The deterministic CLI covers nominal selection, distribution shift, sparse
evidence, unsafe candidates and budget overruns. A repeated-seed held-out
experiment compares the conservative planner against optimistic-safe,
random-safe and no-op controls in stable and shifted regimes. Choices are frozen
before held-out outcomes are generated; the shifted regime uses an oracle flag
and therefore tests abstention rather than shift detection. Tests cover interval
behavior, stable tie-breaking, direct E3.6 forecast hand-off, safety gates,
invalid inputs and fail-closed abstention.

**Status:** implementation validated at code head `60bac1c3fcc98943beb8dad38c35ebd86a03d98d`. E0 push and PR validation each passed **152 tests**, deterministic CLI demonstration and evidence upload; BRAIN-OS CI run #2328 completed both active jobs successfully. Three conditional governance jobs were skipped. Detailed held-out results and limitations are recorded in `docs/E3.7_BOUNDED_PLANNING.md`. PR #265 remains draft/unmerged. The Wilson interval is
only an uncertainty proxy, shift detection is supplied externally, and all
benefit/cost/risk inputs are simulator-defined. No causal, real-world transfer
or AGI claim is made. E3.7 is not promoted to live action selection.


## E3.7.1 — Adaptive fallback and bounded sequences

Implemented a two-window binary-rate shift assessment, explicit model-independent
fallback selector, and short-horizon multi-step sequence planner. The detector
requires minimum samples, a minimum absolute rate change and non-overlapping
Wilson intervals; insufficient data is inconclusive. The fallback selector
does not consume predicted success and only ranks caller-declared reversible,
simulation-only, model-independent-safe options within cost and harm limits.
The sequence planner searches at most 12 candidates and 5 steps, applying
discounted conservative utility and cumulative budget/risk bounds.

Validation includes abrupt/no-shift/insufficient-window cases, fallback contract
gates, no-op abstention, deterministic sequence selection and bounded search.
The implementation remains simulation-only; declared safe-contract fields are
not physical safety guarantees, the shift detector is not a calibrated
change-point detector, and sequence risk uses an additive union-bound proxy.

**Status:** implementation validated at commit `a7f410b2a74ba30cfe928f0579d4a287f7c0309d`. E0 push run #315 and PR run #316 each passed **161 tests** and the deterministic CLI demonstration; BRAIN-OS CI run #2337 passed its active jobs. Three conditional governance jobs were skipped. The shift detector remains a two-window heuristic, and the sequence planner does not model state transitions or dependencies. No action executor, real-world policy promotion, or merge.


## E3.7.2 — Sequential adaptation, learned fallback and failure recovery

Added a two-sided Bernoulli log-likelihood CUSUM detector with explicit
inconclusive/no-alarm/alarm states and detection index; an outcome-based
fallback selector using Wilson lower confidence bounds rather than the primary
predictor; and a deterministic recovery guard that blocks exact failed
plan/context replay during a bounded cooldown while allowing changed context,
a different plan or expiry.

The CLI now exposes a deterministic repeated-seed synthetic experiment across
stable, abrupt-drop and gradual-drop regimes. Tests cover directional alarms,
insufficient evidence, no-alarm behavior, malformed inputs, fallback evidence
and safety gates, cooldown/retry rules and deterministic evaluation.

**Status:** implementation validated at code head `e4ffb1ce50239a2812ede9b18398f9512ddbf238`. E0 push #337 and PR #338 each passed **170 tests** and the deterministic CLI demonstration. The 1,000-seed CUSUM experiment observed 2/1,000 stable alarms (0.2%), 1,000/1,000 abrupt-shift detections (mean delay 32.682 observations), and 1,000/1,000 gradual-drift detections. See `docs/E3.7.2_ADAPTIVE_RECOVERY.md` for protocol and limits. BRAIN-OS CI #2372 passed on the later integrated code head `ba2390af1d4adb9bccea524b3240601d2e3833d7`. The detector threshold is not universally calibrated; the baseline is caller-supplied; fallback safety declarations remain simulator assertions; recovery memory is not yet durable; and the planner still does not roll forward world-model state or encode action dependencies. All work remains simulation-only and unpromoted.


### E3.7 remaining consolidated completion gate

The remaining work is grouped rather than requiring per-substep approval:
1. Extend sequence planning with explicit preconditions, effects and dependency-aware simulated state transitions; reject invalid or cyclic dependencies and prove bounded search.
2. Persist recovery observations and cooldown state in the isolated E0 SQLite store, with restart/replay tests and context-sensitive recovery.
3. Integrate sequential shift assessment, learned fallback, dependency-aware planning and recovery into one simulation loop without enabling execution.
4. Run repeated-seed held-out comparisons against fixed, random-safe and no-op baselines in stable, abrupt-shift, gradual-drift and recovery scenarios; report paired-seed uncertainty and false alarms.
5. Perform an independent contract/security/statistical review, correct findings and rerun E0 plus BRAIN-OS CI.

**Completion rule:** E3.7 is not complete until all five gates pass. No action executor, real-world promotion or merge is authorised by this plan.


## E3.7.3–E3.7.5 — Dependency-aware planning, durable recovery and integration

Added a bounded symbolic state-transition planner. Candidate actions declare
preconditions, add/remove effects and explicit dependencies. The search checks
missing/self/cyclic dependency references, requires dependencies to complete
before use, applies effects to a simulated state, and enforces the existing
candidate-count, step, evidence, reversibility, budget and cumulative-risk
limits. It ranks valid sequences by discounted conservative utility.

Added an isolated SQLite recovery-memory store. Failed plan/context records
persist across store instances, writes are transactional/upserted, and exact
replays are blocked until cooldown expiry. Added a deterministic CLI example
for state transitions and recovery persistence.

Added an integrated synthetic loop that routes stable observations to the
dependency-aware planner and detected shifts to an outcome-based safe fallback,
then applies a recovery cooldown guard. This is a contract demonstration only;
state transitions and safety declarations are supplied, not learned or
validated against a physical world.

**Status:** implementation and regression tests added; CI validation pending.
E3.7 still requires a repeated-seed held-out integrated policy comparison with
fixed, random-safe and no-op baselines, paired-seed uncertainty, and independent
review. No action executor, real-world promotion or merge.


## E3.7.6 — Integrated held-out policy evaluation

Added a repeated-seed synthetic evaluation comparing the integrated adaptive
policy with a fixed dependency-aware sequence, a random-safe route and no-op.
Each seed uses a monitoring stream for shift assessment, separately generated
fallback training outcomes, and independent held-out action outcomes revealed
only after route selection. Stable, abrupt-shift and gradual-drift regimes are
reported separately. The report includes route counts, detection/false-alarm
metrics, mean realised utility, and paired-seed percentile-bootstrap intervals
for integrated-policy utility differences against each baseline.

The utility evaluator is explicitly additive over supplied action outcomes; it
does not yet simulate stochastic action execution, partial plan failure,
correlated effects or recovery from a mid-sequence failure. Bootstrap intervals
quantify seed variability for this simulator, not external validity.

**Status:** implementation and regression tests validated at code head `ba2390af1d4adb9bccea524b3240601d2e3833d7`. E0 push #387 and PR #388 each passed **181 tests** and the deterministic CLI demonstration; BRAIN-OS CI #2372 passed both active jobs (three conditional governance jobs skipped). An internal second-pass review is recorded in `docs/E3.7.2_ADAPTIVE_RECOVERY.md`. The integrated policy matched fixed planning in stable conditions and exceeded it after abrupt shift, but remained statistically below fixed planning in gradual drift (paired difference -0.067; 95% bootstrap interval [-0.094, -0.041]). E3.7 is therefore implementation-validated but not promoted or considered fully closed. No action executor, real-world promotion or merge.


### E3.7 consolidated closure decision

**Implementation and CI:** passed on the isolated E0 feature branch.  
**Research/promotion gate:** remains open. The integrated adaptive policy still
underperforms fixed planning in the gradual-drift simulator, and the simulator
does not model stochastic action execution, partial sequence failure, correlated
risks or learned world-model dynamics. The detector's false-alarm estimate is
specific to the tested finite-horizon Bernoulli generator. An external review
and broader held-out task families are still required.

PR #265 remains draft/unmerged. The main branch and protected BrainOS/NLCI
implementation remain unchanged. No live action authority is enabled.


## E3.8 — Role-based abstraction and compositional transfer

Implemented an isolated symbolic abstraction learner. Demonstrations bind concrete
entity identifiers to explicit semantic roles and entity types. The learner replaces
identifiers with role/type variables while retaining action, precondition and effect
structure. It compares this schema learner against exact-instance memorisation and
evaluates a two-action composition on held-out entity IDs.

The model abstains on unsupported schemas, unknown actions and type mismatches, and
reports ambiguity when conflicting effects have tied support. The deterministic
CLI reports the repeated-seed held-out experiment. Tests cover transfer, memorisation
control, ambiguity, abstention, malformed bindings and deterministic output.

**Evidence pending:** the implementation and CLI integration are committed on the
isolated E0 branch; E0 push/PR validation and BRAIN-OS CI must pass before this
increment can be called implementation-validated. The simulator supplies the
primitive transitions and ontology. The result can demonstrate role-based variable
renaming and composition of known operators only; it cannot establish semantic
understanding, causal discovery, broad transfer or AGI. No promotion or live action
authority is enabled.


### E3.8.1 — Role-based abstraction and compositional transfer

Added an isolated symbolic schema learner. It abstracts concrete entity identifiers
into explicit roles and entity types, learns action/precondition/effect schemas, and
applies them to held-out entity identifiers. The experiment compares this learner
with exact-instance memorisation and composes two independently learned transitions
by feeding each model's predicted effect into its next action precondition.

**Validated at feature head** 0aa43a76cd69b98b9437f55c7bc03f53fa87c871:
- E0 push run #50077851979: **190 tests passed**; deterministic CLI demonstration
  and evidence artifact upload passed.
- 120 independent seeds; 8 training entities and 10 held-out entities per seed;
  2,400 held-out transition predictions.
- Abstract schema learner: 2,400 correct / 2,400 covered (100% accuracy and coverage).
- Exact-instance memory: 0 / 2,400 covered (0% coverage).
- Unknown action probe abstained; type mismatch, insufficient support and tied
  conflicting effects are covered by regression tests.

This closed-world generator supplies all primitive transitions and the ontology;
it tests variable renaming and composition only. It is not evidence of learned
semantics, arbitrary task transfer or AGI. E3.8 remains open for independently
generated task grammars, unseen relation combinations, noisy observations,
stochastic and partial action outcomes, gradual drift, failure learning and
robust held-out validation. No promotion or live action authority.


### E3.8.2 — Stochastic outcomes and online adaptation

Added a Dirichlet-smoothed categorical action-outcome model for success, partial
and failure. Predictions are issued before outcomes; only the selected action's
observed outcome updates the rolling-window model. Added a prequential experiment
against a fixed-repair policy across stable, abrupt-shift, gradual-drift and
unseen-context regimes, with paired-seed bootstrap intervals.

Validated code head: d84c61565afa410973e65917f8fecf1ede73d7a6.
- E0 push run #50078462243: **198 tests passed**; deterministic CLI demonstration
  and evidence upload passed.
- 120 independent seeds per regime; 30 warm-up observations per action; 120
  evaluation episodes per seed; 4,000 paired bootstrap resamples.
- Stable: adaptive 2.229 vs fixed 2.258; difference -0.029 (95% interval
  [-0.067, 0.011]), not a clear difference.
- Abrupt shift: adaptive 2.052 vs fixed 0.760; difference +1.291
  (95% interval [+1.246, +1.336]).
- Gradual drift: adaptive 2.013 vs fixed 1.138; difference +0.875
  (95% interval [+0.833, +0.917]).
- Unseen context: adaptive-minus-fixed +1.750 (95% interval [+1.696, +1.804]).
- After change, adaptive selected inspect in 91.2% of abrupt-shift and 75.8%
  of gradual-drift evaluation episodes.

This supports online adaptation in the stipulated categorical simulator only.
The model is action-level, not a learned causal transition model. Correlated
common-mode failures, stateful partial effects, dependent multi-step execution,
and real-world costs/harm remain open. No policy promotion or live authority.


### E3.8.1 second-pass review closure

Internal review identified and fixed two control-path edge cases: exact-instance
memorisation now remains abstained after conflicting examples, and abstract
schema training makes exact example replay idempotent while rejecting changed
content under an existing example ID. Added two regression tests.

Final code head: 56e3b46ccf9d22f2285c645c6c1230ce07712278.
E0 push run #50079053468: **200 tests passed**; deterministic CLI and evidence
artifact upload passed. This is an internal review, not an external audit.


### E3.8.3 — Stateful partial execution and common-mode failures

Added a stochastic transition simulator with separate success, partial and failure
effects. Partial outcomes apply only their declared effects; downstream actions
proceed only if their dependencies and preconditions are satisfied. Failure stops
the current plan. Dependency graphs are checked for missing references, invalid
order and cycles.

Added a shared episode-level latent shock that raises conditional failure
probabilities across actions in the same failure domain. The experiment compares
independent outcomes with common-mode shock and estimates dependence from separate
paired diagnostic probes, avoiding selection bias from actions blocked by an
earlier failure.

Validated at code head `72292da3fca339345234ad395fb1233642fccd0d`:
- E0 validation #50080622434: **206 tests passed**; deterministic CLI and evidence
  upload passed.
- 500 episodes per regime.
- Full plan completion: 61.2% independent vs 47.8% with common-mode shock.
- Diagnostic paired-probe failure correlation: -0.007 independent vs 0.373
  common-mode.
- Partial execution: 21.4% vs 18.4%; downstream blocking: 10.2% vs 8.4%.

The simulator demonstrates the consequence of a shared latent failure domain
under stipulated probabilities. It does not infer failure domains or estimate
real-world failure rates. This is not a reliability or safety guarantee. The
latest report wording was corrected to describe the diagnostic probes accurately;
validation of that final wording change is pending.

### E3.8 remaining gates

1. Context-aware failure learning: distinguish action, state and environment
   context; update from observed partial/failure outcomes; quantify calibration
   and recovery effectiveness.
2. Generalisation: generate independent task grammars and unseen relation
   combinations; train on one family and test on different held-out families.
3. Drift/noise/partial observability: add noisy observations and gradual changes
   without leaking held-out outcomes into model updates.
4. Integrated comparison: evaluate E3.7 baseline, E3.8 adaptive model, fixed,
   random-safe and no-op policies across stable, abrupt, gradual, common-mode,
   and unseen task families with paired-seed uncertainty.
5. Independent review of model contracts, data leakage, statistical methods,
   and safety boundaries; rerun E0 and BRAIN-OS CI on the final PR head.

E3.8 remains an isolated synthetic research prototype. No policy promotion,
live executor, merge or protected BrainOS/NLCI changes.


### E3.8.3 final wording validation

The final report's claim scope now accurately distinguishes the dependent plan from
separate paired diagnostic probes used to estimate common-shock dependence.
Validated as part of E0 run #50081856843 at the same code head as the E3.8.5
increment: **219 tests passed** and deterministic CLI/evidence upload passed.
The probe correlation result remains -0.007 independent vs +0.373 common-mode
in 500 episodes per regime. This supersedes the earlier "wording validation
pending" note.

### E3.8.4 — Context-aware failure learning and bounded recovery

Added rolling categorical estimates per exact (action, context) pair. Forecasts
are produced before action outcomes; only the selected action's observed result
updates the model. A failed action is temporarily suppressed only in the same
exact context. A changed context remains eligible; success clears the cooldown.
If all candidates are cooling down, the policy uses a no-op rather than forcing
a retry.

Validated at code head preceding the multi-relation transfer increment:
- E0 validation #50081350941: **214 tests passed in 32.18 seconds**; deterministic
  CLI and evidence artifact passed.
- 120 independent seeds × 100 episodes.
- Contextual adaptive recovery utility 1.732 vs fixed-repair retry 0.070.
- Paired difference +1.662; 95% seed-bootstrap interval [+1.603, +1.720].
- 3,484 cooldown suppressions; 1,116 no-op episodes when all candidates were
  cooling down.

This is exact-context simulator learning. The action outcome rates are stipulated
(50% repair failure vs 6% inspect failure); the large advantage is not a
real-world forecast or causal diagnosis. Cooldown state is in-memory, not durable.

### E3.8.5 — Multi-relation compositional transfer

Extended role-based schema transfer to two entity roles and multiple relations,
with a three-step unlock → open → cross task. Each primitive operator is trained
from two distinct entity pairs; the test uses unseen entity identifiers and
feeds each predicted effect into the next operator's preconditions. Exact
instance memorisation is the control.

Validated in E0 run #50081856843:
- **219 tests passed in 20.71 seconds**; deterministic CLI and evidence artifact
  passed.
- 120 independent seeds; 360 held-out composed operator predictions.
- Abstract schema learner: 360/360 correct, 100% coverage.
- Exact-instance memory: 0/360 coverage.
- Changed-relation and unknown-action probes abstained.
- Evidence artifact:
  https://github.com/kjagan75/brain-os-cell-os1/actions/runs/50081856843/artifacts/17128427560

The primitive grammar and ontology are supplied. This is multi-entity binding
and composition of known operators, not arbitrary task grammar induction.

### E3.8 current decision and remaining gates

**Implemented increments:** E3.8.1 role/type abstraction; E3.8.2 online categorical
outcome adaptation; E3.8.3 partial effects/common-mode shocks; E3.8.4 exact-context
failure learning and bounded recovery; E3.8.5 multi-relation composition.

**Still open before E3.8 can close:**
1. Independently generated task grammars and transfer to held-out grammar families,
   not only new entity IDs under supplied operators.
2. Noisy and partially observable state, including explicit uncertainty over
   whether preconditions/effects hold.
3. Calibration of failure/outcome forecasts under held-out distribution shifts,
   with no tuning on final test seeds.
4. An integrated policy comparison across stable, abrupt, gradual, common-mode
   and unseen-task regimes against E3.7, fixed, random-safe and no-op baselines.
5. A consolidated independent architecture, statistical, leakage and safety review.

E3.8 remains an isolated synthetic research prototype. It is not promoted, has no
live executor or real-world action authority, and does not establish AGI. PR #265
remains draft/unmerged; main and protected BrainOS/NLCI implementation code are
unchanged.


### E3.8.6 — Noisy partial observations and Bayesian belief gating

Added a Bayesian symbolic fact observer. It updates a prior belief using repeated
binary sensor reports and supplied sensitivity/specificity, then returns
confirmed_true, confirmed_false or abstain at a confidence threshold. It does
not convert uncertain evidence into a positive precondition.

Validated in E0 run #50082711132:
- **226 tests passed in 28.52 seconds**; deterministic CLI and evidence artifact
  passed.
- 1,000 independent episodes per sensor regime; three readings per fact.
- Low noise: 99.9% accuracy when decided, 100% coverage, Brier 0.0010.
- Moderate noise: 97.4% accuracy when decided, 85.4% coverage, 14.6% abstention,
  Brier 0.0426.
- High noise: 84.8% accuracy when decided, 29.7% coverage, 70.3% abstention,
  Brier 0.1904.
- False-activation rates: 0.1%, 2.0% and 2.4% respectively.

Sensor sensitivity/specificity are supplied and known, and repeated readings are
assumed conditionally independent. The observer does not learn sensor reliability.

### E3.8 cross-family transfer limitation

Added an explicit unseen-task-family probe: the current door-task schema learner
is tested against a container-operation grammar with different action vocabulary,
entity type and relation predicates. It abstains. This is safe behavior, but it
confirms the model does not yet align independently generated grammars. We must
not claim arbitrary task grammar transfer.

### E3.8 current implementation status

Implemented and tested increments now cover:
- role/type abstraction and exact-instance controls;
- three-step, multi-entity, multi-relation composition;
- online categorical action outcome adaptation;
- stateful partial effects and common-mode failures;
- exact-context failure learning and bounded cooldown recovery;
- Bayesian belief updates under noisy partial observations;
- fail-closed abstention on changed relations, unknown actions and an unseen
  task-family probe.

Remaining closure gates:
1. Learn or infer cross-family predicate/operator alignment with independent
   grammar generators and held-out grammar families.
2. Learn sensor reliability or robustly handle unknown/correlated sensor errors,
   not only known independent sensor channels.
3. Integrate belief uncertainty, stochastic transitions and recovery into one
   end-to-end policy; compare E3.7, E3.8, fixed, random-safe and no-op baselines
   across stable, abrupt, gradual, common-mode and unseen-task regimes.
4. Evaluate calibration and false-action rates on separate calibration and final
   held-out seed partitions.
5. Complete a consolidated second-pass architecture/statistical/leakage/safety
   review and rerun E0 plus BRAIN-OS CI on the exact final PR head.

E3.8 is not closed or promoted until these gates are met. It remains a synthetic
research prototype with no live executor or action authority.


### E3.8.7 — Integrated belief-gated adaptive policy evaluation

Added one integrated synthetic loop connecting Bayesian precondition belief
gating, contextual categorical outcome learning, repair/inspect selection,
exact-context cooldown recovery, fail-closed no-op and a shared episode-level
common-mode shock. Fixed-repair, random-safe and no-op baselines use the same
hidden precondition sequence and noisy observations.

Validated at code head `06d32ff270cea6fa1bb023f12545219f77ff8751`:
- E0 validation #50083767801: **229 tests passed in 29.54 seconds**; deterministic
  CLI demonstration and evidence artifact passed.
- 120 independent seeds × 120 episodes per regime.

| Regime | E3.8 adaptive | Fixed repair | Random-safe | No-op | Adaptive − fixed (95% interval) |
|---|---:|---:|---:|---:|---:|
| Stable | 1.834 | 1.892 | 1.874 | 0.000 | -0.057 [-0.090, -0.024] |
| Abrupt shift | 1.609 | 0.660 | 1.250 | 0.000 | +0.949 [+0.905, +0.994] |
| Gradual drift | 1.618 | 1.000 | 1.388 | 0.000 | +0.619 [+0.577, +0.660] |
| Common-mode shock | 1.180 | 1.374 | 1.352 | 0.000 | -0.194 [-0.238, -0.151] |
| Unseen context | 1.177 | -0.014 | 0.793 | 0.000 | +1.191 [+1.140, +1.242] |

**Interpretation:** adaptive learning improves on fixed repair in abrupt, gradual
and unseen-context regimes, but is worse in stable and common-mode regimes. The
common-mode disadvantage is statistically material. The current model learns
marginal action/context frequencies but does not infer a latent shared cause
affecting all actions. Stable conditions also reveal a small adaptation cost.
These negative results are retained; E3.8 is not promoted.

The fixed-repair comparator is not a byte-for-byte rerun of E3.7's full planner.
A matched E3.7-vs-E3.8 comparison, latent common-cause inference, separate
calibration/final held-out seed partitions and independent review remain open.


### E3.8.8 — Bayesian latent common-cause inference and shock-aware recovery

The integrated evaluation exposed a failure mode: marginal action outcome learning
underperformed fixed repair during shared common-mode shocks. Added a Bayesian
detector that infers an episode-level latent shock from three diagnostic probes,
then added a shock-aware adaptive policy that can abstain with no-op when the
posterior exceeds threshold. The detector uses known prior/likelihood inputs and
conditional independence; it does not learn a causal graph.

Validated code head preceding the standalone CLI/documentation updates:
- E0 validation #50085257898: **235 tests passed in 34.87 seconds**; deterministic
  CLI demonstration and evidence artifact passed.
- 120 independent seeds × 120 episodes per regime.
- Common-mode detector: 85.2% sensitivity, 98.2% specificity and 92.0% precision
  in the stipulated mixed-shock regime; false alarms in no-shock regimes were
  about 1.8–2.0%.
- Shock-aware policy vs fixed repair: stable -0.147 [-0.180, -0.112];
  abrupt +0.886 [+0.836, +0.936]; gradual +0.634 [+0.585, +0.682];
  common-mode +0.053 [+0.019, +0.086]; unseen context +1.201 [+1.151, +1.251].
- In common-mode conditions, shock-aware utility was 1.430 vs original adaptive
  1.196 and fixed repair 1.377.

This reduces the common-mode weakness, but introduces a stable-regime penalty
from false alarms and is not universally better than the original adaptive
policy. The detector relies on known likelihoods and independent probes. The
standalone 5,000-episode calibration report is now exposed by the CLI and will
be validated on the latest head.

### E3.8 current closure assessment

Implemented increments cover transfer over supplied role schemas, stochastic
outcome learning, partial effects/dependencies, common-mode simulation,
contextual failure recovery, noisy belief gating, a multi-policy integrated
evaluation, and Bayesian common-cause inference.

Still not closed:
1. Learn sensor reliability and cross-family predicate/operator alignment from
   evidence rather than supplied likelihoods/ontology.
2. Handle correlated/adversarial observations and unknown latent causes.
3. Run a matched E3.7 full-planner vs E3.8 policy comparison on separate
   calibration and untouched final-test seeds.
4. Evaluate multiple independently generated grammar families, not just
   role-bound operators with known semantics.
5. Complete independent architecture/statistical/leakage/safety review.

The negative integrated results and the shock-aware policy's stable-regime cost
remain part of the evidence. No promotion or live authority.


### E3.8.8 final detector calibration and contract review

The standalone common-cause detector is now included in the deterministic CLI.
At code head `a0e925cc4c543b7fe20094290a85a5b158a956c8`, E0 run #50086332462
completed with **238 tests passed in 43.95 seconds** and the deterministic demo
plus evidence artifact succeeded:
https://github.com/kjagan75/brain-os-cell-os1/actions/runs/50086332462/artifacts/17132050512

Standalone detector evaluation: 5,000 normal-only and 5,000 mixed-shock episodes.
- Normal-only: specificity 97.82%, false-alarm rate 2.18%.
- Mixed common-mode: sensitivity 82.94%, specificity 98.14%, precision 92.00%,
  accuracy 95.02%, Brier 0.0422.
- 851 shocks detected, 175 missed, 74 false alarms in the mixed sample.

Second-pass internal contract review tightened state-fact and dependency
validation, plan shape/IDs, failure-domain scoping for common-mode shocks, and
three-probe detector type/documentation consistency. Regression tests cover the
new contracts. This is not an external audit.

### E3.8 final status

The implemented prototype now contains:
- variable/role/type abstraction and multi-step relation composition;
- stochastic categorical outcome learning, including partial outcomes;
- stateful partial effects, dependency checks and failure-domain scoped shocks;
- context-specific failure learning, cooldown and no-op abstention;
- Bayesian belief gating under noisy partial observations;
- Bayesian common-cause inference from paired diagnostic probes;
- an integrated adaptive/shock-aware/fixed/random-safe/no-op simulator comparison.

The work is **not ready for promotion**. The integrated comparison still exposes
a stable-regime cost for shock-aware detection, and the detector assumes known
probe likelihoods and conditional independence. Cross-family grammar alignment,
learned sensor reliability, unknown/correlated observations, matched E3.7
comparison on untouched held-out seeds, and external independent review remain
open. PR #265 remains draft/unmerged; no live executor or action authority.
