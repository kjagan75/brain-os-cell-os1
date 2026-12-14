# C.7.2.4 — Stability and accuracy refinement

**Status:** implementation in isolated branch; development CI/evidence pending. No merge, no freeze, no confirmation run.
**Parent:** C.7.2.3 / PR #157.
**Branch:** `agi/c7-2-4-stability-accuracy-refinement`

## Questions this increment tests

1. **Delayed-memory recursive instability.** The current learner supplies previous state/action features to temporal candidates, but held-out rollouts can still diverge. Candidate explanations include an inappropriate current-state simplicity preference, accumulated recursive error, and a risk score that observes action novelty but omits state growth. These are hypotheses, not established causes.
2. **Mixed-dynamics horizon-1 selection.** The previous unweighted average across horizons can allow a long-horizon improvement to offset a weak one-step model. C.7.2.4 gives horizon 1 an explicit 40% weight while retaining h2/h4/h8 terms.
3. **Interval sharpness.** Use four risk bands and a 95th-percentile target (rather than three bands and 93%); this follows a first development pass that narrowed some intervals but under-covered the shifted regime to test narrower intervals. Add recursive growth and state-envelope proximity to risk so intervals can widen when small errors compound. Coverage must remain within the acceptance band; narrower intervals alone are not success.
4. **Candidate parity.** Compare the selected predictor against the exact matching current, temporal, or ensemble baseline identity. When identities match, RMSE, rollout counts and unstable counts must match exactly.

## Implementation changes

- Weighted validation score: 0.40·h1 + 0.25·h2 + 0.20·h4 + 0.15·h8.
- Reduce the current-state simplicity preference from a 25% score tolerance to 3%; retain temporal information when it materially improves validation.
- Select an ensemble only when its validation score beats the best single candidate by at least 1%.
- Extend risk with recursive state growth and proximity to the training state envelope, in both fitting and restored-model evaluation.
- Calibrate four risk bands at 90% empirical coverage target, retaining monotone radii and the existing 3× global-radius cap.
- Add explicit tests for the weighted objective, growth-aware risk, and interval monotonicity/bounds.

## Fresh development protocol

- New development namespace: **13,000,000+** (training, validation, calibration and evaluation).
- Confirmation namespace: **11,000,000+** remains reserved and untouched.
- 24 folds per family; 4 train, 2 validation, 2 calibration and 4 paired evaluation seeds per fold.
- 96 evaluation seeds per family; in-domain and shifted regimes use the same evaluation seed IDs.
- The evaluation and audit are development-only. No confirmation workflow is added or invoked by this increment.

## Development review gates

- All selected metrics finite; audit integrity 13/13 or better with explicit new checks.
- Every selected identity must map to an exact baseline identity; all parity comparisons must have zero metric/count deltas.
- Shifted coverage target 85–95% at every family/horizon, and no family/horizon below 80%.
- Zero unstable selected-model rollouts is the target; any remaining instability must be diagnosed, not hidden by dropping failed rollouts.
- Report interval width and effective coverage (unstable rollouts count as uncovered); interval-width reductions count only if coverage remains in range.
- Compare mixed-dynamics h1 against all finite baselines, and inspect delayed-memory instability by horizon and seed.

Passing development gates permits a separate freeze review; it does not automatically authorize confirmation. Confirmation seeds must remain untouched until the candidate, calibration and acceptance criteria are frozen. No C.7.3 advancement is implied.

## Limitations

This is a synthetic scalar benchmark with a finite, manually specified model family. The shifted regime is a defined synthetic mechanism change, not broad real-world distribution shift. Empirical intervals are not distribution-free OOD guarantees. Passing these tests would not establish AGI or real-world model safety.
