# Sprint 1 — Integrated continuously learning loop

Status: first implementation on an isolated feature branch; not merged.

## Reuse decisions

- Reuses the existing E2E-4 incremental PCA implementation for an unsupervised compact representation.
- Reuses the existing Node.js SQLite runtime capability and WAL mode; no new database or native dependency.
- Reuses held-out seeds, explicit baselines and retained negative comparisons.
- Does not duplicate E2E-10 hidden-variable, missingness, calibration or Bayesian intervention modules.
- Keeps the pre-existing scalar BrainAgent untouched. This increment is a separate multi-sensor path pending validation.

## Integrated loop

1. Observe: four raw sensor channels from a two-factor synthetic environment; hidden simulator state is never passed to the agent.
2. Represent: PCA learns two factors from bootstrap sensor observations; no latent labels are supplied.
3. Remember: each experience, retrieval reference and model snapshot is committed to SQLite in one transaction.
4. Predict: an online two-output latent dynamics model predicts the next representation and tracks residual variance.
5. Experiment: evaluate five bounded candidate actions using predicted goal distance plus an uncertainty cost.
6. Act: apply the selected action to the environment.
7. Evaluate: compare held-out prediction with a persistence baseline and report paired-seed learned-policy versus deterministic-random outcomes.
8. Learn: update model weights from the observed next sensor state and persist the updated model.

## Validation contract

- Representation: 4 observed channels to 2 learned factors; PCA is fit only on bootstrap experience.
- Prediction: compare against a persistence predictor on separate held-out seeds.
- Policy: 20 held-out episodes; report learned-versus-random outcomes without assuming a win.
- Persistence: close/reopen SQLite; check model, representation and experience restoration plus additional post-restart updates.
- No simulator hidden state, equations or future observations enter learner calls.
- All actions are bounded; no external model or network dependency.

## Known limitations

This is a small synthetic system and not AGI evidence. PCA is a batch bootstrap representation in this increment; fully online representation adaptation and stability are future work. The linear latent predictor is intentionally simple; nonlinear model promotion requires held-out evidence. Memory retrieval is recorded as explicit episodic context but is not yet used as a residual correction. Goal-policy performance may be weaker than random and must be reported honestly.


## Exact-head validation evidence

Validated feature commit: 661c8f4ff785efc26ec862fd6c3096c400285950.

- BRAIN-OS CI run #49082978151: passed, including all 5 Sprint 1 tests and the runnable restart experiment.
- E2E Research Validation run #49082978164: passed; the existing E2E-4 through E2E-10 regression/evidence workflow remains green.
- Learned representation: 4 raw sensor channels compressed to 2 factors; explained variance 1.0 on the declared synthetic bootstrap set.
- Held-out prediction: 100 transitions; latent MAE 0.037276 versus persistence baseline 0.167924 (about 77.8% lower error).
- Held-out control: 20 paired seeds, 35 actions per episode. Mean goal-distance improvement was 0.746582 for the learned policy versus 0.580979 for deterministic random actions; learned policy had greater improvement on 20/20 seeds. Paired mean improvement difference was 0.165603, 95% paired t interval [0.129743, 0.201463].
- Continual learning and restart: 260 bootstrap updates/experiences grew to 500 online; restart restored the 500-update model and 500 experiences; 60 more updates persisted after restart (560 total).

These results are limited to one deterministic synthetic environment and one stable zero-state goal. They do not establish cross-domain generalisation or AGI.

## Remaining Sprint 1 work

- Connect episodic retrieval to prediction/planning rather than only retaining retrieved episode references in the trace.
- Reuse the existing E004.1P SQLite semantic knowledge store in the same cognitive loop; do not create a second semantic store.
- Test multiple goals, altered dynamics and surface-variable changes with untouched held-out tasks.
- Add online representation adaptation and stability/forgetting checks.
- Profile CPU, RAM, database growth and per-episode latency on ordinary home hardware.
