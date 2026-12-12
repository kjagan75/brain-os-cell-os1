# CLM v0.1.2 Confirmatory Evaluator

**Status:** Implemented; synthetic contract tests only. Confirmatory execution has not been run.
**Branch:** `brain-os-core-learning-model-v0-1`
**Protocol:** [Frozen v0.1.2 validation protocol](CLM-VALIDATION-PROTOCOL-V0.1.2.md)
**Calibration harness:** [CLM v0.1.2 calibration harness](CLM-CALIBRATION-HARNESS-V0.1.2.md)

## 1. Purpose and execution boundary

This evaluator consumes the machine-readable JSON produced by the calibration harness. It reads only the two frozen candidate selections and provenance metadata. It does not choose configurations, tune thresholds, inspect confirmatory outcomes before fitting, or modify the freeze.

It is deliberately absent from CI. Importing the module and running its synthetic tests does not generate confirmatory data. The command is manual and must only be invoked after:
1. the user explicitly authorises calibration execution;
2. calibration seeds 2101–2120 complete successfully;
3. the resulting calibration JSON is reviewed and archived;
4. its exact source commit is recorded;
5. the user separately authorises the confirmatory run.

## 2. Frozen configuration contract

The freeze file must contain:
- experiment identifier `CLM v0.1.2 calibration-only configuration selection`;
- `freezeRecord.protocolId = CLM-V0.1.2-FROZEN-VALIDATION-PROTOCOL`;
- a 40-character calibration source commit;
- Candidate A selected `kappa`;
- Candidate B selected `rho` and `alphaFraction`;
- frozen protocol partition dimensions: 740 training rows, five calibration blocks, 60 rows per block.

The evaluator validates the freeze before reserving or generating any confirmatory data. Supply the expected calibration commit explicitly with `--freeze-commit`; a mismatch stops execution.

## 3. Confirmatory interaction evaluation

For each seed 3001–3020:
- 700 isolated warm-up rows and 40 joint-action discovery rows;
- five independent 60-row calibration blocks;
- 500 held-out joint-action rows, generated on an independent stream.

The final candidate models are fitted on the 740 training rows plus all 300 calibration rows, using the frozen A/B configuration. Held-out outcomes are used only for the final score and never for fitting, configuration selection, threshold adjustment, or feature selection.

### Controls

- **Linear baseline:** fixed 11 base features (bias, eight sensors, two action channels).
- **Frozen v0.1.1:** original selector implementation; its original penalty grid and calibration-only one-standard-error selection are retained.
- **Random-feature control:** deterministic random nonlinear features, matched to each candidate's selected nonlinear feature count; fit on training plus calibration.
- **Shuffled-outcome control:** deterministic permutation of training outcomes only, preserving input/action rows. Calibration outcomes remain unshuffled and held-out outcomes never enter training.
- **Action-blind control:** fixed bias plus eight sensor features; no action channels or action interaction features.

All controls use the same observed inputs and feature dictionary, without latent factors or hidden environment metadata.

## 4. Null-world evaluation

For each seed 4001–4020:
- 740 training rows;
- five independent 60-row calibration blocks;
- 300 held-out joint-action rows;
- interaction coefficient exactly zero and an independent mapping.

The already-frozen A/B configurations are applied without retuning. Null calibration outcomes are used only in the final refit; null held-out outcomes are scored once. The evaluator reports false nonlinear selections, Wilson 95% intervals, paired seed-level relative MAE degradation versus linear, and its 95% interval.

## 5. Statistical and stability reporting

- Per-seed and aggregate MAE for both candidates and every control.
- Paired seed-level Student t 95% intervals (20 seeds, df=19, fixed critical value 2.093024054) for candidate-minus-control improvements.
- Mean-MAE relative improvement over linear.
- Feature-count mean, SD, median, minimum and maximum; feature identities per seed.
- Feature-selection frequencies across confirmatory seeds.
- Sensor-pair, sensor-action and action-pair family counts and selection rates.
- Five leave-one-calibration-block-out resamples per seed, reporting feature frequencies, pairwise Jaccard similarity and prediction variation on calibration inputs (outcomes are not used for this stability calculation).
- CPU user/system time, elapsed time, heap delta, SQLite file bytes, parameter count, solver iterations, rejected near-zero-energy features, and pivot diagnostics.
- SQLite exact restart prediction, continued update, and raw-row retention checks for each candidate.
- Node version, platform and architecture.

The acceptance object reports each registered gate independently. It does not convert a partial pass into an overall scientific success. A full pass still supports only compact predictive feature selection within the supplied synthetic feature grammar.

## 6. Fail-closed, one-shot execution

The command reserves a persistent marker at:
`brain-os-v1/world-model/.clm-v012-confirmatory-run.started`

The marker is created exclusively before any confirmatory seed is generated. It is not deleted after success or failure. This prevents a second run from the same checkout, including a retry after an interrupted or failed run. An output path is also reserved before evaluation begins. Do not delete the marker, change seeds, or run the evaluator from a fresh checkout to repeat the experiment.

If a numerical solver failure occurs, execution stops and the one-shot marker remains. Do not patch and rerun these confirmatory seeds; document the failure and create a new v0.1.3 protocol with fresh confirmatory seeds.

## 7. Commands (not authorised for execution yet)

First capture the exact calibration implementation commit and include it in the calibration output:

```bash
BRAIN_OS_SOURCE_COMMIT=$(git rev-parse HEAD) npm run clm:discovery:v012:calibrate --prefix brain-os-v1/world-model > clm-v012-calibration.json
```

After calibration output review and separate confirmatory authorisation, run once:

```bash
npm run clm:discovery:v012:confirm --prefix brain-os-v1/world-model -- \
  --freeze clm-v012-calibration.json \
  --freeze-commit <40-character-calibration-commit> \
  --output clm-v012-confirmatory-results.json
```

The calibration and confirmatory commands are not invoked by CI. CI runs only unit and contract tests.

## 8. Explicitly not done

- No calibration seeds 2101–2120 were executed.
- No confirmatory interaction seeds 3001–3020 were generated or evaluated.
- No null seeds 4001–4020 were generated or evaluated.
- No PR, merge, integration or main-branch change was made.
