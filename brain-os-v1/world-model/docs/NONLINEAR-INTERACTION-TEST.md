# Nonlinear Interaction Learning — Test Protocol

## Question
Can the learner notice that an additive model is insufficient, learn a missing action-pair interaction from a small number of consequences, and retain previously learned single-action effects?

## World and training
- Four directly observed state variables; three action channels.
- The transition contains the previously validated additive effects plus one hidden interaction: actions 0 and 1 jointly add a small effect to state variable 2.
- Initial training: 1,600 no-op/isolated-action transitions. Joint action combinations never appear.
- Freeze the validated additive predictor after this phase.

## Adaptation
- Add a separate, zero-initialized, 12-parameter residual head with three pairwise action-product features per output.
- It receives 40 transitions with actions 0 and 1 jointly active.
- The base additive predictor remains immutable; only the residual head changes.
- Record prequential checkpoints after 5, 10, 20 and 40 outcomes.

## Evaluation
- 20 seeds.
- Held-out pair combinations (actions 0 and 1), triple combinations (0, 1 and 2), and no-op/isolated-action retention stream.
- Evaluate after adaptation; no held-out outcomes update either model.
- Compare adapted learner with frozen additive baseline. Report interaction coefficient estimate, MAE, parameter count and retained rows.

## Pass criteria
- Adapted pair and triple prediction improve over frozen additive baseline.
- Estimated action-0/action-1 interaction coefficient approaches the hidden coefficient.
- Single-action prediction remains close to the frozen additive baseline.
- Residual learner uses 12 parameters and retains zero observations.

## Scientific boundaries
The pairwise interaction feature family is provided by the experiment design. This tests low-cost online adaptation to one nonlinear interaction, not autonomous feature invention, general causal discovery or AGI.
