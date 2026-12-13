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
