# BRAIN-OS E2E-7.1 — Discriminative Experiment Selection and Selective Retention

## Objective
Address two specific E2E-7 findings: information-gain selection did not beat random interventions in the E2E-7 world, and the warm-start retention result was effectively tied.

## Experiment A: discriminative mechanism identification
- Hidden mechanism is one of three candidate nonlinear response functions: y=(x-c)^2, with c in {-1, 0, +1}.
- Candidate family is declared, but the active mechanism identity is hidden from the learner.
- The learner chooses among interventions x in {-1, 0, +1}, receives a noisy scalar response, and updates a Bayesian posterior over the three mechanisms.
- Compare expected-information-gain selection with uniform random intervention under equal 12-observation budgets.
- Evaluate posterior identification accuracy across 60 balanced seeded trials.

## Experiment B: selective retention under a local mechanism shift
- Two independent observed output mechanisms share an input but are learned independently.
- One output mechanism remains stable; the other changes at a declared shift.
- Compare selective adaptation (preserve stable output model; reset and relearn changed output) with global reset (reset both and relearn both).
- Use identical post-shift observations and budgets for both strategies.
- Evaluate stable-output retention and changed-output adaptation on held-out inputs.

## Predeclared acceptance gates
1. Information-gain identification accuracy exceeds random selection by at least 15 percentage points over 60 balanced trials.
2. Information-gain accuracy is at least 80%.
3. Selective retention stable-output MAE is at least 50% lower than global-reset stable-output MAE.
4. Both selective and global adaptation changed-output MAE are below 0.03 (ensures a fair adaptation task).
5. All tests pass and complete per-seed/per-trial evidence is retained.

## Controls and safeguards
- Based on E2E-7 branch; E2E-7 and earlier experiments remain unchanged.
- The two experiments are reported separately; no composite score hides a failed gate.
- Candidate functions are supplied; this tests identification and intervention choice within a finite candidate family, not arbitrary function invention.
- Same budgets, noise model, and observations for compared strategies.
- The evaluator's hidden mechanism identity is not passed to the learner.
- Failed gates are reported; thresholds are not adjusted after results.

## Limitations
This is a deliberately small, controlled test of discriminative intervention selection and selective memory retention. It does not establish open-ended causal discovery, broad transfer, arbitrary representation invention, or AGI.
